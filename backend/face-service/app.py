"""Local-only live face verifier. Run with uvicorn app:app --host 127.0.0.1 --port 8001."""
import base64
import hashlib
import math
import os
import threading
import urllib.request
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

os.environ.setdefault("OPENCV_IO_MAX_IMAGE_PIXELS", "4194304")
import cv2
import mediapipe as mp
import numpy as np
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parent
MODELS = ROOT / "models"
ZOO = "https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/"
TASK_URL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task"
LOCK = threading.Lock()  # YuNet input size and OpenCV inference buffers are mutable.
THRESHOLD = float(os.getenv("SFACE_COSINE_THRESHOLD", "0.363"))
if not 0 < THRESHOLD < 1:
    raise ValueError("Invalid SFace threshold")


def model(url, digest, local=None):
    path = local if local and local.exists() else MODELS / url.split("/")[-1]
    if not path.exists():
        MODELS.mkdir(exist_ok=True)
        tmp = path.with_suffix(".download")
        urllib.request.urlretrieve(url, tmp)
        if hashlib.sha256(tmp.read_bytes()).hexdigest() != digest:
            raise ValueError(f"Invalid model download: {path.name}")
        tmp.replace(path)
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(f"Invalid model: {path.name}")
    return str(path)


@asynccontextmanager
async def lifespan(app):
    global detector, recognizer, landmarker
    cv2.setNumThreads(2)
    yunet = model(ZOO + "face_detection_yunet/face_detection_yunet_2023mar.onnx",
                  "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4")
    sface = model(ZOO + "face_recognition_sface/face_recognition_sface_2021dec.onnx",
                  "0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79")
    task = model(TASK_URL, "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff",
                 ROOT.parents[1] / "frontend/public/face_landmarker.task")
    detector = cv2.FaceDetectorYN.create(yunet, "", (320, 320), 0.65, 0.3, 500)
    recognizer = cv2.FaceRecognizerSF.create(sface, "")
    options = mp.tasks.vision.FaceLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=task),
        num_faces=2, output_face_blendshapes=True)
    with mp.tasks.vision.FaceLandmarker.create_from_options(options) as landmarker:
        yield


app = FastAPI(lifespan=lifespan)


def require(ok, message="Look at the camera and follow the arrows. Try again."):
    if not ok:
        raise HTTPException(422, message)


def decode(data):
    require(data.startswith(("data:image/jpeg;base64,", "data:image/png;base64,")) and len(data) <= 600000,
            "Invalid image.")
    try:
        raw = base64.b64decode(data.split(",", 1)[1], validate=True)
        img = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
    except (ValueError, cv2.error):
        img = None
    require(img is not None, "Could not read the image.")
    return img


def detect(img):
    h, w = img.shape[:2]
    detector.setInputSize((w, h))
    _, faces = detector.detect(img)
    return [] if faces is None else faces


def feature(img):
    faces = detect(img)
    require(len(faces) == 1, "Show only one face in good light.")
    aligned = recognizer.alignCrop(img, faces[0])
    return recognizer.feature(aligned).copy()


def similarity(a, b):
    score = float(recognizer.match(a, b, cv2.FaceRecognizerSF_FR_COSINE))
    require(math.isfinite(score), "Could not compare faces.")
    return score


def pose(img):
    result = landmarker.detect(mp.Image(image_format=mp.ImageFormat.SRGB,
                                        data=cv2.cvtColor(img, cv2.COLOR_BGR2RGB)))
    require(len(result.face_landmarks) == 1 and len(result.face_blendshapes) == 1,
            "Show only one face in good light.")
    pts = result.face_landmarks[0]
    left, right = pts[33].x, pts[263].x
    require(right - left > 0.055 and all(0.005 < p.x < 0.995 and 0.005 < p.y < 0.995 for p in pts),
            "Keep your whole face inside the oval.")
    eyes = {c.category_name: c.score for c in result.face_blendshapes[0]}
    return ((pts[1].x - left) / (right - left) - 0.5, eyes.get("eyeBlinkLeft", -1), eyes.get("eyeBlinkRight", -1))


def check_pose(step, values, *, blink_only=False):
    yaw, left, right = values
    require(min(left, right) >= 0)
    if step == "blink":
        # Without a head turn, require a clear blink with slight JPEG-compression margin vs frontend (>= 0.40).
        require(abs(yaw) < 0.24 and min(left, right) >= (0.34 if blink_only else 0.30),
                "Close both eyes briefly, then open.")
    elif step == "front":
        require(abs(yaw) <= 0.20 and max(left, right) <= 0.32, "Look straight with both eyes open.")
    else:
        require(step in ("left", "right") and yaw * (1 if step == "right" else -1) >= 0.14)


class DetectRequest(BaseModel):
    image: str


class CompareRequest(BaseModel):
    image1: str
    image2: str
    threshold: float = Field(default=THRESHOLD, gt=0, lt=1)


class LiveRequest(BaseModel):
    frames: list[str] = Field(min_length=3, max_length=5)
    steps: list[Literal["front", "blink", "left", "right"]] = Field(min_length=3, max_length=5)
    reference: str | None = None
    threshold: float = Field(default=THRESHOLD, gt=0, lt=1)


@app.get("/health")
def health():
    return {"status": "ok", "live": True, "default_cosine_threshold": THRESHOLD}


@app.post("/detect")
def detect_faces(req: DetectRequest):
    with LOCK:
        faces = detect(decode(req.image))
        return {"faceCount": len(faces), "faces": [
            dict(zip(("x", "y", "width", "height", "score"), map(float, f[[0, 1, 2, 3, 14]]))) for f in faces]}


@app.post("/compare")
def compare(req: CompareRequest):
    with LOCK:
        score = similarity(feature(decode(req.image1)), feature(decode(req.image2)))
        return {"matched": score >= req.threshold, "score": score, "threshold": req.threshold,
                "metric": "cosine", "referenceFaceCount": 1, "selfieFaceCount": 1}


@app.post("/live")
def live(req: LiveRequest):
    require(len(req.frames) == len(req.steps))
    blink_only = req.steps == ["front", "blink", "front"]
    if blink_only:
        require(req.reference is not None)
    else:
        require(len(req.steps) == 5 and req.steps[::2] == ["front"] * 3
                and "blink" in req.steps[1::2] and any(s in ("left", "right") for s in req.steps[1::2]))
    with LOCK:
        features = []
        for step, data in zip(req.steps, req.frames):
            img = decode(data)
            check_pose(step, pose(img), blink_only=blink_only)
            features.append(feature(img))
        require(all(similarity(features[0], f) >= req.threshold for f in features[1:]),
                "Keep the same face in view.")
        if req.reference is None:
            return {"live": True}
        ref = feature(decode(req.reference))
        score = min(similarity(ref, f) for f in features[::2])
        return {"live": True, "matched": score >= req.threshold, "score": score}
