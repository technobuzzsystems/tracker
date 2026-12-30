"""
Lightweight YuNet (face detection) + SFace (face recognition) FastAPI microservice.
RAM usage: ~150-300 MB on CPU (safe for shared VPS).

Models auto-download on first start into ./models/ from OpenCV Zoo if not present:
  - face_detection_yunet_2023mar.onnx (~230 KB)
  - face_recognition_sface_2021dec.onnx (~38 MB)

Run:
  pip install -r requirements.txt
  uvicorn app:app --host 127.0.0.1 --port 8001
"""

import base64
import os
import re
import urllib.request
from pathlib import Path
from typing import Optional

import cv2
import numpy as np
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

MODELS_DIR = Path(__file__).parent / "models"
MODELS_DIR.mkdir(parents=True, exist_ok=True)

YUNET_PATH = MODELS_DIR / "face_detection_yunet_2023mar.onnx"
SFACE_PATH = MODELS_DIR / "face_recognition_sface_2021dec.onnx"

YUNET_URL = (
    "https://github.com/opencv/opencv_zoo/raw/main/models/"
    "face_detection_yunet/face_detection_yunet_2023mar.onnx"
)
SFACE_URL = (
    "https://github.com/opencv/opencv_zoo/raw/main/models/"
    "face_recognition_sface/face_recognition_sface_2021dec.onnx"
)

DEFAULT_COSINE_THRESHOLD = float(os.getenv("SFACE_COSINE_THRESHOLD", "0.363"))
DETECTION_SCORE_THRESHOLD = float(os.getenv("YUNET_SCORE_THRESHOLD", "0.75"))

app = FastAPI(title="Siddhivinayak YuNet + SFace Face Service", version="1.0.0")

_detector: Optional[cv2.FaceDetectorYN] = None
_recognizer: Optional[cv2.FaceRecognizerSF] = None


def ensure_models() -> None:
    if not YUNET_PATH.exists():
        print(f"[face-service] Downloading YuNet model to {YUNET_PATH}...")
        urllib.request.urlretrieve(YUNET_URL, str(YUNET_PATH))
    if not SFACE_PATH.exists():
        print(f"[face-service] Downloading SFace model to {SFACE_PATH}...")
        urllib.request.urlretrieve(SFACE_URL, str(SFACE_PATH))


def get_models():
    global _detector, _recognizer
    if _detector is None or _recognizer is None:
        ensure_models()
        _detector = cv2.FaceDetectorYN.create(
            str(YUNET_PATH),
            "",
            (320, 320),
            score_threshold=DETECTION_SCORE_THRESHOLD,
            nms_threshold=0.3,
            top_k=5000,
        )
        _recognizer = cv2.FaceRecognizerSF.create(str(SFACE_PATH), "")
    return _detector, _recognizer


def decode_base64_image(data: str) -> np.ndarray:
    if not data:
        raise HTTPException(status_code=400, detail="Empty image data.")
    cleaned = re.sub(r"^data:image/[a-zA-Z0-9.+-]+;base64,", "", data.strip())
    try:
        raw = base64.b64decode(cleaned)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid base64 image: {exc}")
    arr = np.frombuffer(raw, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(status_code=400, detail="Could not decode image bytes.")
    return img


def detect_largest_face(img: np.ndarray, detector: cv2.FaceDetectorYN):
    h, w = img.shape[:2]
    detector.setInputSize((w, h))
    _, faces = detector.detect(img)
    if faces is None or len(faces) == 0:
        return None, 0
    # Pick the largest face by bounding box area
    largest = max(faces, key=lambda f: float(f[2]) * float(f[3]))
    return largest, len(faces)


class DetectRequest(BaseModel):
    image: str


class CompareRequest(BaseModel):
    image1: str
    image2: str
    threshold: Optional[float] = None


@app.get("/health")
def health():
    return {
        "status": "ok",
        "yunet_exists": YUNET_PATH.exists(),
        "sface_exists": SFACE_PATH.exists(),
        "default_cosine_threshold": DEFAULT_COSINE_THRESHOLD,
    }


@app.post("/detect")
def detect(req: DetectRequest):
    detector, _ = get_models()
    img = decode_base64_image(req.image)
    h, w = img.shape[:2]
    detector.setInputSize((w, h))
    _, faces = detector.detect(img)
    if faces is None or len(faces) == 0:
        return {"faceCount": 0, "faces": []}

    results = []
    for f in faces:
        results.append(
            {
                "x": float(f[0]),
                "y": float(f[1]),
                "width": float(f[2]),
                "height": float(f[3]),
                "score": float(f[14]),
            }
        )
    return {"faceCount": len(results), "faces": results}


@app.post("/compare")
def compare(req: CompareRequest):
    detector, recognizer = get_models()
    img1 = decode_base64_image(req.image1)
    img2 = decode_base64_image(req.image2)

    face1, count1 = detect_largest_face(img1, detector)
    if face1 is None:
        raise HTTPException(status_code=422, detail="No face detected in reference image.")

    face2, count2 = detect_largest_face(img2, detector)
    if face2 is None:
        raise HTTPException(status_code=422, detail="No face detected in live selfie.")

    aligned1 = recognizer.alignCrop(img1, face1)
    aligned2 = recognizer.alignCrop(img2, face2)

    feat1 = recognizer.feature(aligned1)
    feat2 = recognizer.feature(aligned2)

    score = float(recognizer.match(feat1, feat2, cv2.FaceRecognizerSF_FR_COSINE))
    threshold = float(req.threshold) if req.threshold is not None else DEFAULT_COSINE_THRESHOLD
    matched = score >= threshold

    return {
        "matched": matched,
        "score": round(score, 4),
        "threshold": threshold,
        "metric": "cosine",
        "referenceFaceCount": count1,
        "selfieFaceCount": count2,
    }
