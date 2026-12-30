import base64
import unittest
from unittest.mock import patch
import cv2
import numpy as np

import app


class LiveTests(unittest.TestCase):
    def setUp(self):
        self.steps = ["front", "blink", "front", "right", "front"]
        self.front = (0, .02, .03)
        self.blink = (0, .76, .84)
        self.turn = (.26, .08, .03)
        self.poses = [self.front, self.blink, self.front, self.turn, self.front]
        self.req = app.LiveRequest(frames=list("abcde"), reference="ref", steps=self.steps)

    def run_scan(self, scores):
        with patch.object(app, 'decode', side_effect=lambda data: data), \
             patch.object(app, 'pose', side_effect=self.poses), \
             patch.object(app, 'feature', side_effect=lambda data: data), \
             patch.object(app, 'similarity', side_effect=scores):
            return app.live(self.req)

    def test_correct_sequence(self):
        self.assertTrue(self.run_scan([.78] * 7)["matched"])

    def test_both_action_orders(self):
        self.req.steps = ["front", "left", "front", "blink", "front"]
        self.poses = [self.front, (-.3, .03, .02), self.front, self.blink, self.front]
        self.assertTrue(self.run_scan([.78] * 7)["matched"])

    def test_still_face_or_wink_rejected(self):
        for pose in (self.front, (0, .7, .01)):
            self.poses[1] = pose
            with self.assertRaises(app.HTTPException):
                self.run_scan([.78] * 7)

    def test_wrong_direction_rejected(self):
        self.poses[3] = (-.26, .03, .02)
        with self.assertRaises(app.HTTPException):
            self.run_scan([.78] * 7)

    def test_different_person_during_challenge(self):
        with self.assertRaises(app.HTTPException):
            self.run_scan([.76, .79, .10, .74])

    def test_every_front_must_match_reference(self):
        self.assertFalse(self.run_scan([.78] * 6 + [.12])["matched"])

    def test_multiple_faces_rejected(self):
        with patch.object(app, "detect", return_value=[object(), object()]):
            with self.assertRaises(app.HTTPException):
                app.feature(None)


class ModelSmokeTest(unittest.IsolatedAsyncioTestCase):
    async def test_blank_image(self):
        img = np.zeros((320, 320, 3), np.uint8)
        photo = "data:image/jpeg;base64," + base64.b64encode(cv2.imencode(".jpg", img)[1]).decode()
        async with app.lifespan(app.app):
            self.assertEqual(app.detect_faces(app.DetectRequest(image=photo))["faceCount"], 0)
            with self.assertRaises(app.HTTPException) as exc:
                app.live(app.LiveRequest(frames=[photo]*5, steps=["front", "blink", "front", "left", "front"]))
            self.assertEqual(exc.exception.status_code, 422)
