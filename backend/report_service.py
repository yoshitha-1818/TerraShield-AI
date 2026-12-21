"""PDF Disaster Impact Report generator using ReportLab."""
from __future__ import annotations

import io
from pathlib import Path
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    Image as RLImage,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)


def generate_impact_report_pdf(
    assessment: dict[str, Any],
    artifact_dir: Path,
    geojson_data: dict[str, Any],
) -> bytes:
    """Build a downloadable PDF report from a completed assessment and its artifacts."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=letter,
        leftMargin=0.6 * inch,
        rightMargin=0.6 * inch,
        topMargin=0.55 * inch,
        bottomMargin=0.55 * inch,
        title=f"TerraShield Impact Report - {assessment['id']}",
        author="TerraShield AI",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "TSHeading",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=18,
        textColor=colors.HexColor("#0f2c3f"),
        spaceAfter=4,
    )
    subtitle_style = ParagraphStyle(
        "TSSubtitle",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9.5,
        textColor=colors.HexColor("#4c6478"),
        spaceAfter=12,
    )
    section_style = ParagraphStyle(
        "TSSection",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=12,
        textColor=colors.HexColor("#103c42"),
        spaceBefore=10,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "TSBody",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=12.5,
        textColor=colors.HexColor("#1f2d3d"),
    )
    caption_style = ParagraphStyle(
        "TSCaption",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=8.5,
        textColor=colors.HexColor("#2f4558"),
        alignment=1,
    )

    elements: list[Any] = []

    elements.append(Paragraph("TerraShield AI — Satellite Disaster Impact Report", title_style))
    elements.append(
        Paragraph(
            f"Assessment ID: <b>{assessment['id']}</b> | Generated from completed Dual-Head Siamese U-Net ensemble inference",
            subtitle_style,
        )
    )

    # Event metadata table
    coord_note = (
        f"Georeferenced ({assessment.get('crs') or 'GeoTIFF CRS'} -> EPSG:4326)"
        if assessment.get("georeferenced")
        else f"Pixel-space only ({assessment['image_width']} x {assessment['image_height']} px; no embedded georeferencing)"
    )
    meta_rows = [
        ["Event Name", assessment["event_name"], "Disaster Category", assessment["disaster_type"].title()],
        ["Created (UTC)", assessment["created_at"], "Overall Severity", assessment["severity"]],
        ["Damaged Ratio", f"{assessment['damaged_percentage']:.1f}% ({assessment['damaged_buildings']}/{assessment['total_buildings']})", "Mean Confidence", f"{assessment['mean_loc_confidence']:.4f}"],
        ["Loc Threshold", f"{assessment['loc_threshold']:.2f}", "Inference Time", f"{assessment['inference_time_ms']} ms"],
        ["Spatial Reference", coord_note, "Model Pipeline", assessment["model_version"]],
    ]
    meta_table = Table(meta_rows, colWidths=[1.2 * inch, 2.4 * inch, 1.25 * inch, 2.45 * inch])
    meta_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#eef4f7")),
                ("BACKGROUND", (2, 0), (2, -1), colors.HexColor("#eef4f7")),
                ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.2),
                ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor("#172636")),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd8e2")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    elements.append(meta_table)
    elements.append(Spacer(1, 10))

    # Building damage breakdown
    elements.append(Paragraph("Building Damage Distribution", section_style))
    total = max(assessment["total_buildings"], 1)
    px_areas = assessment.get("pixel_areas", {})
    dist_rows = [
        ["Damage Class", "Detected Buildings", "Share (%)", "Building Pixel Area (px^2)"],
        [
            "No Damage",
            str(assessment["no_damage_count"]),
            f"{(assessment['no_damage_count'] / total * 100) if assessment['total_buildings'] else 0.0:.1f}%",
            f"{px_areas.get('no-damage', 0):,}",
        ],
        [
            "Minor Damage",
            str(assessment["minor_damage_count"]),
            f"{(assessment['minor_damage_count'] / total * 100) if assessment['total_buildings'] else 0.0:.1f}%",
            f"{px_areas.get('minor-damage', 0):,}",
        ],
        [
            "Major Damage",
            str(assessment["major_damage_count"]),
            f"{(assessment['major_damage_count'] / total * 100) if assessment['total_buildings'] else 0.0:.1f}%",
            f"{px_areas.get('major-damage', 0):,}",
        ],
        [
            "Destroyed",
            str(assessment["destroyed_count"]),
            f"{(assessment['destroyed_count'] / total * 100) if assessment['total_buildings'] else 0.0:.1f}%",
            f"{px_areas.get('destroyed', 0):,}",
        ],
        [
            "Total Detected",
            str(assessment["total_buildings"]),
            "100.0%" if assessment["total_buildings"] else "0.0%",
            f"{sum(px_areas.values()):,}",
        ],
    ]
    dist_table = Table(dist_rows, colWidths=[2.0 * inch, 1.7 * inch, 1.5 * inch, 2.1 * inch])
    dist_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f2c3f")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
                ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#eef4f7")),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("ALIGN", (1, 0), (-1, -1), "RIGHT"),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd8e2")),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    elements.append(dist_table)
    elements.append(Spacer(1, 10))

    # Visual imagery panels
    elements.append(Paragraph("Satellite Imagery & AI Prediction Overlays", section_style))
    img_w = 3.35 * inch
    aspect = assessment["image_height"] / max(assessment["image_width"], 1)
    img_h = min(2.35 * inch, max(1.4 * inch, img_w * aspect))

    def _load_rl_img(filename: str) -> Any:
        p = artifact_dir / filename
        if not p.exists():
            return Paragraph("Image unavailable", body_style)
        return RLImage(str(p), width=img_w, height=img_h)

    vis_table = Table(
        [
            [_load_rl_img("pre.png"), _load_rl_img("post.png")],
            [Paragraph("1. Pre-Disaster Satellite RGB", caption_style), Paragraph("2. Post-Disaster Satellite RGB", caption_style)],
            [_load_rl_img("overlay.png"), _load_rl_img("confidence.png")],
            [
                Paragraph("3. AI Damage Overlay (Green: None, Yellow: Minor, Orange: Major, Red: Destroyed)", caption_style),
                Paragraph(f"4. Building Localization Confidence (Threshold {assessment['loc_threshold']:.2f})", caption_style),
            ],
        ],
        colWidths=[3.65 * inch, 3.65 * inch],
    )
    vis_table.setStyle(
        TableStyle(
            [
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    elements.append(vis_table)
    elements.append(Spacer(1, 8))

    # GeoJSON reference + Top building footprints
    elements.append(Paragraph("GeoJSON Vector Export & Building Sample", section_style))
    features = geojson_data.get("features", [])
    elements.append(
        Paragraph(
            f"GeoJSON Endpoint: <b>{assessment['geojson_url']}</b> | "
            f"Exported Features: <b>{len(features)}</b> discrete building polygons "
            f"(minimum polygon filter: 15 px^2, majority vote over 4 damage classes).",
            body_style,
        )
    )
    elements.append(Spacer(1, 6))

    if features:
        top_features = sorted(
            features,
            key=lambda f: (f["properties"].get("damage_class", 0), f["properties"].get("area_pixels", 0)),
            reverse=True,
        )[:15]
        b_rows = [["Building ID", "Damage Category", "Loc Confidence", "Area (px^2)"]]
        for feat in top_features:
            props = feat["properties"]
            b_rows.append(
                [
                    f"#{props.get('building_id')}",
                    str(props.get("damage_label", "")),
                    f"{float(props.get('loc_confidence', 0.0)):.4f}",
                    f"{float(props.get('area_pixels', 0.0)):,.1f}",
                ]
            )
        b_table = Table(b_rows, colWidths=[1.4 * inch, 2.2 * inch, 1.8 * inch, 1.9 * inch])
        b_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#103c42")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 8),
                    ("ALIGN", (2, 0), (-1, -1), "RIGHT"),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd8e2")),
                    ("TOPPADDING", (0, 0), (-1, -1), 3.5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5),
                ]
            )
        )
        elements.append(b_table)
    else:
        elements.append(Paragraph("No discrete building polygons exceeded the localization threshold and minimum area filter.", body_style))

    doc.build(elements)
    return buf.getvalue()
