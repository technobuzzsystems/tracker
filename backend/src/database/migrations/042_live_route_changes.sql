-- Active route changes affect future fixes only. Keep the session, break and check-in intact.
ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS route_revision integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS tracking_route_history (
  session_id uuid REFERENCES work_area_tracking_sessions(id) ON DELETE CASCADE,
  revision integer NOT NULL,
  effective_at timestamptz NOT NULL,
  changed_by uuid,
  routes jsonb NOT NULL,
  PRIMARY KEY(session_id,revision)
);

CREATE OR REPLACE FUNCTION tracking_routes_for(worker uuid, selected uuid) RETURNS jsonb
LANGUAGE sql STABLE AS $$
  SELECT coalesce(jsonb_agg(to_jsonb(route) ORDER BY route.id),'[]'::jsonb)
  FROM (SELECT id,route_name,route_type,coverage_mode,latitude,longitude,radius_m,path_points,waypoints
        FROM employee_work_areas WHERE employee_id=worker AND is_active
          AND (selected IS NULL OR id=selected)) route;
$$;

CREATE OR REPLACE FUNCTION change_active_routes() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  worker uuid;
  current_shift record;
  snapshot jsonb;
  changed_at timestamptz;
  actor uuid;
BEGIN
  IF TG_OP='UPDATE' AND OLD.is_active IS NOT DISTINCT FROM NEW.is_active THEN RETURN NEW; END IF;
  IF TG_OP='DELETE' THEN
    IF NOT OLD.is_active THEN RETURN OLD; END IF;
    worker:=OLD.employee_id;
  ELSE
    IF TG_OP='INSERT' AND NOT NEW.is_active THEN RETURN NEW; END IF;
    worker:=NEW.employee_id;
  END IF;
  FOR current_shift IN
    SELECT id,started_at,route_revision,work_area_id,route_mode FROM work_area_tracking_sessions
    WHERE employee_id=worker AND status='active' ORDER BY id FOR UPDATE
  LOOP
    IF TG_WHEN='BEFORE' THEN
      -- Capture the original selection once, including a sweeper tracking a single route.
      IF current_shift.route_revision=0 THEN
        INSERT INTO tracking_route_history(session_id,revision,effective_at,routes)
        VALUES(current_shift.id,0,current_shift.started_at,tracking_routes_for(worker,
          CASE WHEN current_shift.route_mode='single' THEN current_shift.work_area_id END))
        ON CONFLICT DO NOTHING;
      END IF;
    ELSE
      snapshot:=tracking_routes_for(worker,NULL);
      changed_at:=clock_timestamp();
      actor:=nullif(current_setting('tracker.route_actor',true),'')::uuid;
      -- A bulk assignment can touch several rows in one transaction. Publish only its final set.
      IF EXISTS (SELECT 1 FROM tracking_route_history WHERE session_id=current_shift.id
        AND revision=current_shift.route_revision AND routes=snapshot AND revision>0) THEN CONTINUE; END IF;
      INSERT INTO tracking_route_history(session_id,revision,effective_at,changed_by,routes)
      VALUES(current_shift.id,current_shift.route_revision+1,changed_at,actor,snapshot);
      UPDATE work_area_exits SET return_time=changed_at,updated_at=changed_at,
        duration_minutes=greatest(0,round(extract(epoch FROM (changed_at-exit_time))/60))::int,
        closure_reason='Assignment changed by admin'
        WHERE session_id=current_shift.id AND return_time IS NULL;
      UPDATE work_area_tracking_sessions SET
        route_revision=route_revision+1,
        route_mode=CASE WHEN jsonb_array_length(snapshot)=1 THEN 'single' ELSE 'all' END,
        work_area_id=CASE WHEN jsonb_array_length(snapshot)=1 THEN (snapshot->0->>'id')::uuid END,
        current_zone_status='checking',
        gps_state=CASE WHEN gps_state='authorized_break' THEN gps_state
                       WHEN jsonb_array_length(snapshot)=0 THEN 'waiting_for_route' ELSE 'checking_location' END,
        consecutive_outside_count=0,consecutive_inside_count=0,first_outside_at=NULL,
        last_outside_ping_at=NULL,last_distance_m=NULL,updated_at=changed_at
      WHERE id=current_shift.id;
    END IF;
  END LOOP;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS capture_active_routes ON employee_work_areas;
CREATE TRIGGER capture_active_routes BEFORE INSERT OR UPDATE OF is_active OR DELETE ON employee_work_areas
FOR EACH ROW EXECUTE FUNCTION change_active_routes();
DROP TRIGGER IF EXISTS refresh_active_routes ON employee_work_areas;
CREATE TRIGGER refresh_active_routes AFTER INSERT OR UPDATE OF is_active OR DELETE ON employee_work_areas
FOR EACH ROW EXECUTE FUNCTION change_active_routes();
