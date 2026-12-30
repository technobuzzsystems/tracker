# Live attendance scanner

Deploy the Angular app, Node API and Python face service together. Older clients cannot provide a live challenge. Rebuild the Capacitor app for devices that ship their own web assets. Keep a supervised manual attendance process available during rollout.

## Local service

From the repository root on Windows, use Python 3.14 and Node 24. The isolated environment in this workspace is under `backend/.tmp/face-env`.

```powershell
python -m venv backend/.tmp/face-env
backend/.tmp/face-env/Scripts/python.exe -m pip install -r backend/face-service/requirements.txt
backend/.tmp/face-env/Scripts/python.exe -m uvicorn app:app --app-dir backend/face-service --host 127.0.0.1 --port 8001
```

On Linux, use the environment's `bin/python` and install the OS libraries needed by OpenCV and MediaPipe. Keep the service on a private interface. Start it before the Node API and supervise both processes in production. Check `GET http://127.0.0.1:8001/health` for `"live": true` after startup.

The first start caches the OpenCV Zoo YuNet and SFace models in `backend/face-service/models`. The MediaPipe task is included in `frontend/public`. If deployed separately, the service downloads that task once. The server verifies model checksums before loading them. Pre-stage the files on hosts without internet access.

The Node API uses these defaults, also shown in `backend/.env.example`.

```dotenv
FACE_SERVICE_URL=http://127.0.0.1:8001
FACE_SERVICE_THRESHOLD=0.363
FACE_SERVICE_TIMEOUT_MS=8000
```

The existing PostgreSQL attendance, geo and workflow schema must be present, including migrations 035 and 040. No new migration is required. Install the locked npm dependencies in both apps. Build the frontend with `npm run build` in `frontend`. Serve the web app over HTTPS or localhost for camera and location access. The browser uses local model assets. Verification still requires access to the API.

## Operational checks

- Register the current phone from the employee portal and approve it. Field face login requires exactly one approved active employee linked to that device ID. Use password or OTP login to link a new phone. A browser device ID alone is not hardware attestation.
- Field scans require an approved registration photo in `face_enrollment_requests`. A supervisor can register an employee directly. Payroll self-service and kiosk scans use the approved `employee_face_templates.photo_data` photo. Re-enroll accounts with missing photos. Employees cannot replace an existing self-service template on their own.
- For field face login, punch-in, punch-out and supervisor-assisted employee attendance, keep your face in the oval and blink slowly once. Enrollment, payroll self-service, kiosk and bulk scans still include a head turn. An offline system voice reads prompts when installed for the selected language.
- The API issues one-use challenges valid for 90 seconds. PostgreSQL stores challenges and recent frame hashes for replay checks. Frame hashes expire after ten minutes. Protect the public login and challenge routes with rate limits at the ingress.
- Assigned work areas apply to both field punches and supervisor scans. Kiosk, payroll self-service and admin bulk actions check GPS and applicable configured geofences. Group photos only suggest matches. Bulk marking requires a live admin scan.
- Deploy the face service before the API, then update the web and mobile clients. Updated clients send `supportsBlinkOnly: true` when requesting a challenge. The API selects three frames (eyes open, closed, open) for field attendance. Older clients and other flows keep five frames. The service checks for one consistent face across all frames and compares each open, forward-facing frame with the registered photo for attendance. Only the leading photo is used for the usual attendance record. Avoid logging request bodies or camera images. Apply access and retention controls to stored enrollment and attendance photos.
- The cosine threshold is a starting value, not a probability. Validate false acceptance, false rejection, replay resistance and end-to-end latency on representative employee phones and lighting conditions before wider rollout. The blink and turn check is not certified presentation attack detection.

## Tests

```powershell
node --test backend/test-face-attendance.js
Push-Location backend/face-service
../.tmp/face-env/Scripts/python.exe -B -m unittest test_live
Pop-Location
Push-Location frontend
node node_modules/vitest/vitest.mjs run src/app/core/services/face-pose.spec.ts
Pop-Location
```

The Node suite uses simulated database records. The Python suite uses controlled pose and comparison outputs plus a blank frame against the loaded models. No employee records are needed.
