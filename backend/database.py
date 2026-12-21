"""SQLite persistence layer for completed disaster damage assessments."""
from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator


class AssessmentRepository:
    """Persistent storage for assessment metadata, stats, and artifact references."""

    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(str(self.db_path), timeout=30.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS assessments (
                    id TEXT PRIMARY KEY,
                    event_name TEXT NOT NULL,
                    disaster_type TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    status TEXT NOT NULL,
                    loc_threshold REAL NOT NULL,
                    image_width INTEGER NOT NULL,
                    image_height INTEGER NOT NULL,
                    original_pre_width INTEGER NOT NULL,
                    original_pre_height INTEGER NOT NULL,
                    original_post_width INTEGER NOT NULL,
                    original_post_height INTEGER NOT NULL,
                    dimension_mismatch INTEGER NOT NULL,
                    georeferenced INTEGER NOT NULL,
                    crs TEXT,
                    bounds_json TEXT,
                    total_buildings INTEGER NOT NULL,
                    no_damage_count INTEGER NOT NULL,
                    minor_damage_count INTEGER NOT NULL,
                    major_damage_count INTEGER NOT NULL,
                    destroyed_count INTEGER NOT NULL,
                    damaged_buildings INTEGER NOT NULL,
                    damaged_percentage REAL NOT NULL,
                    severity TEXT NOT NULL,
                    mean_loc_confidence REAL NOT NULL,
                    pixel_area_json TEXT NOT NULL,
                    inference_time_ms INTEGER NOT NULL,
                    model_version TEXT NOT NULL
                );
                """
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_assessments_created_at ON assessments (created_at DESC);"
            )

    @staticmethod
    def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
        aid = row["id"]
        bounds = json.loads(row["bounds_json"]) if row["bounds_json"] else None
        pixel_areas = json.loads(row["pixel_area_json"])
        return {
            "id": aid,
            "event_name": row["event_name"],
            "disaster_type": row["disaster_type"],
            "created_at": row["created_at"],
            "status": row["status"],
            "loc_threshold": row["loc_threshold"],
            "image_width": row["image_width"],
            "image_height": row["image_height"],
            "original_pre_size": [row["original_pre_width"], row["original_pre_height"]],
            "original_post_size": [row["original_post_width"], row["original_post_height"]],
            "dimension_mismatch": bool(row["dimension_mismatch"]),
            "georeferenced": bool(row["georeferenced"]),
            "crs": row["crs"],
            "bounds_wgs84": bounds,
            "total_buildings": row["total_buildings"],
            "no_damage_count": row["no_damage_count"],
            "minor_damage_count": row["minor_damage_count"],
            "major_damage_count": row["major_damage_count"],
            "destroyed_count": row["destroyed_count"],
            "damaged_buildings": row["damaged_buildings"],
            "damaged_percentage": row["damaged_percentage"],
            "severity": row["severity"],
            "mean_loc_confidence": row["mean_loc_confidence"],
            "pixel_areas": pixel_areas,
            "inference_time_ms": row["inference_time_ms"],
            "model_version": row["model_version"],
            "images": {
                "pre": f"/api/assessments/{aid}/images/pre",
                "post": f"/api/assessments/{aid}/images/post",
                "overlay": f"/api/assessments/{aid}/images/overlay",
                "confidence": f"/api/assessments/{aid}/images/confidence",
            },
            "geojson_url": f"/api/assessments/{aid}/geojson",
            "report_url": f"/api/assessments/{aid}/report",
        }

    def save_assessment(self, record: dict[str, Any]) -> dict[str, Any]:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO assessments (
                    id, event_name, disaster_type, created_at, status,
                    loc_threshold, image_width, image_height,
                    original_pre_width, original_pre_height,
                    original_post_width, original_post_height,
                    dimension_mismatch, georeferenced, crs, bounds_json,
                    total_buildings, no_damage_count, minor_damage_count,
                    major_damage_count, destroyed_count, damaged_buildings,
                    damaged_percentage, severity, mean_loc_confidence,
                    pixel_area_json, inference_time_ms, model_version
                ) VALUES (
                    ?, ?, ?, ?, ?,
                    ?, ?, ?,
                    ?, ?,
                    ?, ?,
                    ?, ?, ?, ?,
                    ?, ?, ?,
                    ?, ?, ?,
                    ?, ?, ?,
                    ?, ?, ?
                )
                """,
                (
                    record["id"],
                    record["event_name"],
                    record["disaster_type"],
                    record["created_at"],
                    record["status"],
                    record["loc_threshold"],
                    record["image_width"],
                    record["image_height"],
                    record["original_pre_size"][0],
                    record["original_pre_size"][1],
                    record["original_post_size"][0],
                    record["original_post_size"][1],
                    int(record["dimension_mismatch"]),
                    int(record["georeferenced"]),
                    record.get("crs"),
                    json.dumps(record["bounds_wgs84"]) if record.get("bounds_wgs84") else None,
                    record["total_buildings"],
                    record["no_damage_count"],
                    record["minor_damage_count"],
                    record["major_damage_count"],
                    record["destroyed_count"],
                    record["damaged_buildings"],
                    record["damaged_percentage"],
                    record["severity"],
                    record["mean_loc_confidence"],
                    json.dumps(record["pixel_areas"]),
                    record["inference_time_ms"],
                    record["model_version"],
                ),
            )
        created = self.get_assessment(record["id"])
        assert created is not None
        return created

    def list_assessments(self, limit: int = 100) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM assessments ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [self._row_to_dict(r) for r in rows]

    def get_assessment(self, assessment_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM assessments WHERE id = ?",
                (assessment_id,),
            ).fetchone()
        return self._row_to_dict(row) if row is not None else None

    def delete_assessment(self, assessment_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM assessments WHERE id = ?", (assessment_id,))
            return cur.rowcount > 0
