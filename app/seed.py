import csv
import json
import random
from pathlib import Path

from app.config import DATA_DIR, DB_PATH, REFERENCE_TODAY
from app.db import db_session, log_audit, reset_db
from app.domain import derive_progression_stages, lookup_compatibility
from app.ingestion import _insert_claim, ingest_all_seed_files


def generate_synthetic_data_files(data_dir: Path = DATA_DIR) -> dict[str, int]:
    data_dir.mkdir(parents=True, exist_ok=True)
    rng = random.Random(20261212)
    counts: dict[str, int] = {}

    # 1. products.csv (10 SKUs across Jetson, Carrier, Sensors, Enclosure, Actuator)
    products = [
        {
            "id": "SKU-JET-ORIN-NX16",
            "name": "Jetson Orin NX 16GB Dev Kit",
            "family": "Compute",
            "series": "Orin NX",
            "status": "Active",
            "price_inr": 78500,
            "specs": "100 TOPS AI · 16GB LPDDR5 · 4x CSI-2",
            "aliases": "Orin NX 16G|JET-ORIN-NX",
            "customer_part_maps": 14,
            "datasheet_ref": "DS-JET-ORIN-NX16",
            "reorder_interval_days": 120,
            "lifecycle_next": "SKU-CAR-ORIN-PRO|SKU-ENC-IP65-AL",
            "stage": "devkit",
        },
        {
            "id": "SKU-JET-AGX-64",
            "name": "Jetson AGX Orin 64GB Dev Kit",
            "family": "Compute",
            "series": "AGX Orin",
            "status": "Active",
            "price_inr": 195000,
            "specs": "275 TOPS · 64GB · Dual 10GbE",
            "aliases": "AGX Orin 64|JET-AGX-64",
            "customer_part_maps": 9,
            "datasheet_ref": "DS-JET-AGX-64",
            "reorder_interval_days": 150,
            "lifecycle_next": "SKU-CAR-AGX-IND|SKU-SEN-LIDAR-3D",
            "stage": "devkit",
        },
        {
            "id": "SKU-CAR-ORIN-PRO",
            "name": "ThinkCarrier Orin NX Industrial Carrier",
            "family": "Carriers",
            "series": "Orin Carrier",
            "status": "Active",
            "price_inr": 24500,
            "specs": "2x CAN-FD · Dual GbE · -40C to 85C",
            "aliases": "Orin Carrier Pro|CAR-ORIN",
            "customer_part_maps": 11,
            "datasheet_ref": "DS-CAR-ORIN-PRO",
            "reorder_interval_days": 90,
            "lifecycle_next": "SKU-ENC-IP65-AL|SKU-SEN-LIDAR-3D",
            "stage": "carrier",
        },
        {
            "id": "SKU-CAR-AGX-IND",
            "name": "ThinkCarrier AGX Rugged Baseboard",
            "family": "Carriers",
            "series": "AGX Carrier",
            "status": "Active",
            "price_inr": 42000,
            "specs": "4x GMSL2 · Isolated CAN · 24V Input",
            "aliases": "AGX Baseboard|CAR-AGX",
            "customer_part_maps": 6,
            "datasheet_ref": "DS-CAR-AGX-IND",
            "reorder_interval_days": 90,
            "lifecycle_next": "SKU-SEN-CAM-GMSL|SKU-ENC-IP65-AL",
            "stage": "carrier",
        },
        {
            "id": "SKU-SEN-LIDAR-3D",
            "name": "RoboScan 3D 32-Beam Solid-State LiDAR",
            "family": "Sensors",
            "series": "RoboScan",
            "status": "Active",
            "price_inr": 112000,
            "specs": "120m range · IP67 · ROS2 Humble driver",
            "aliases": "3D LiDAR 32|SEN-LIDAR-3D",
            "customer_part_maps": 8,
            "datasheet_ref": "DS-SEN-LIDAR-3D",
            "reorder_interval_days": 180,
            "lifecycle_next": "SKU-ENC-IP65-AL",
            "stage": "sensors",
        },
        {
            "id": "SKU-SEN-CAM-GMSL",
            "name": "StereoDepth GMSL2 Global Shutter Camera",
            "family": "Sensors",
            "series": "StereoDepth",
            "status": "Active",
            "price_inr": 31000,
            "specs": "120fps · Sync trigger · IP65",
            "aliases": "GMSL2 Stereo Cam|CAM-GMSL",
            "customer_part_maps": 12,
            "datasheet_ref": "DS-SEN-CAM-GMSL",
            "reorder_interval_days": 120,
            "lifecycle_next": "SKU-ENC-IP65-AL",
            "stage": "sensors",
        },
        {
            "id": "SKU-ENC-IP65-AL",
            "name": "ThermalShield IP65 CNC Aluminium Enclosure",
            "family": "Enclosures",
            "series": "ThermalShield",
            "status": "Active",
            "price_inr": 14500,
            "specs": "Passive finned heatsink · M12 bulkhead",
            "aliases": "IP65 Enclosure|ENC-IP65",
            "customer_part_maps": 7,
            "datasheet_ref": "DS-ENC-IP65-AL",
            "reorder_interval_days": 90,
            "lifecycle_next": "SKU-JET-ORIN-PROD",
            "stage": "enclosure",
        },
        {
            "id": "SKU-JET-ORIN-PROD",
            "name": "Jetson Orin NX Production Module (10-Pack)",
            "family": "Compute",
            "series": "Orin Production",
            "status": "Active",
            "price_inr": 540000,
            "specs": "Production SOM · 5-yr lifecycle",
            "aliases": "Orin NX SOM 10pk",
            "customer_part_maps": 4,
            "datasheet_ref": "DS-JET-ORIN-PROD",
            "reorder_interval_days": 60,
            "lifecycle_next": "",
            "stage": "production",
        },
    ]
    with (data_dir / "products.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(products[0].keys()))
        writer.writeheader()
        writer.writerows(products)
    counts["products"] = len(products)

    # 2. compatibility.csv
    compat_rules = [
        {
            "rule_code": "RULE-J401",
            "source_sku_id": "SKU-JET-ORIN-NX16",
            "target_sku_id": "SKU-CAR-ORIN-PRO",
            "relation": "compatible",
            "note": "Direct 260-pin SO-DIMM pin-out match; supports full 25W TDP.",
            "source_note": "HW-SPEC-2026-04",
            "validated_by": "Ananya Iyer",
            "validated_at": "2026-09-14",
        },
        {
            "rule_code": "RULE-C204",
            "source_sku_id": "SKU-CAR-ORIN-PRO",
            "target_sku_id": "SKU-ENC-IP65-AL",
            "relation": "compatible",
            "note": "Mounting boss alignment + thermal pad kit included.",
            "source_note": "MECH-CAD-112",
            "validated_by": "Ananya Iyer",
            "validated_at": "2026-10-02",
        },
        {
            "rule_code": "RULE-L301",
            "source_sku_id": "SKU-CAR-ORIN-PRO",
            "target_sku_id": "SKU-SEN-LIDAR-3D",
            "relation": "compatible",
            "note": "GbE + PTP IEEE-1588 sync verified on JetPack 6.1.",
            "source_note": "ROS2-BENCH-09",
            "validated_by": "Ananya Iyer",
            "validated_at": "2026-10-18",
        },
        {
            "rule_code": "RULE-A501",
            "source_sku_id": "SKU-JET-AGX-64",
            "target_sku_id": "SKU-CAR-AGX-IND",
            "relation": "compatible",
            "note": "699-pin Molex connector verified for 60W industrial envelope.",
            "source_note": "HW-SPEC-2026-11",
            "validated_by": "Ananya Iyer",
            "validated_at": "2026-10-25",
        },
        {
            "rule_code": "RULE-G602",
            "source_sku_id": "SKU-CAR-AGX-IND",
            "target_sku_id": "SKU-SEN-CAM-GMSL",
            "relation": "requires-adapter",
            "note": "Requires FAKRA-to-M12 harness for IP65 drone bay.",
            "source_note": "CAB-NOTE-07",
            "validated_by": "Ananya Iyer",
            "validated_at": "2026-11-01",
        },
        {
            "rule_code": "RULE-P701",
            "source_sku_id": "SKU-CAR-ORIN-PRO",
            "target_sku_id": "SKU-JET-ORIN-PROD",
            "relation": "compatible",
            "note": "Drop-in production SOM migration from Dev Kit.",
            "source_note": "PROD-MIG-03",
            "validated_by": "Ananya Iyer",
            "validated_at": "2026-11-12",
        },
    ]
    with (data_dir / "compatibility.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(compat_rules[0].keys()))
        writer.writeheader()
        writer.writerows(compat_rules)
    counts["compatibility"] = len(compat_rules)

    # 3. zoho_accounts.csv (6 core accounts + same-name-different-GSTIN trap + synthetic filler accounts)
    zoho_rows = [
        {
            "external_id": "ZOH-1001",
            "preferred_entity_id": "acct-acme",
            "name": "Acme Robotics Pvt Ltd",
            "legal_entity": "Acme Robotics Private Limited",
            "parent_name": "Acme Group",
            "gstin": "29ABCDE1234F1Z5",
            "email": "dev.menon@acmerobotics.in",
            "phone": "+91 98450 11223",
            "city": "Bengaluru",
            "state": "KA",
            "pincode": "560038",
            "sector": "Robotics OEM",
            "owner_id": "meera",
            "owner_name": "Meera Krishnan",
            "ingested_at": "2025-01-15",
            "valid_from": "2025-01-15",
            "excerpt": "Zoho CRM master account for Acme Robotics Pvt Ltd (Bengaluru HQ).",
        },
        {
            "external_id": "ZOH-1002",
            "preferred_entity_id": "acct-vayu",
            "name": "Vayu Drones Pvt Ltd",
            "legal_entity": "Vayu Drones Private Limited",
            "parent_name": "",
            "gstin": "29VAYUD4421M1Z8",
            "email": "arjun@vayudrones.in",
            "phone": "+91 98801 55442",
            "city": "Bengaluru",
            "state": "KA",
            "pincode": "560064",
            "sector": "Autonomous Drones",
            "owner_id": "",
            "owner_name": "Unassigned",
            "ingested_at": "2026-02-10",
            "valid_from": "2026-02-10",
            "excerpt": "Zoho CRM record for Vayu Drones Pvt Ltd, Yelahanka flight lab.",
        },
        {
            "external_id": "ZOH-1003",
            "preferred_entity_id": "acct-iisc",
            "name": "IISc Autonomous Systems Lab 4",
            "legal_entity": "Indian Institute of Science (IISc)",
            "parent_name": "Indian Institute of Science (IISc)",
            "gstin": "29AAATI0012K1Z1",
            "email": "prof.rao@iisc.ac.in",
            "phone": "+91 80 2293 2000",
            "city": "Bengaluru",
            "state": "KA",
            "pincode": "560012",
            "sector": "University Lab",
            "owner_id": "vikram",
            "owner_name": "Vikram Rao",
            "ingested_at": "2025-06-12",
            "valid_from": "2025-06-12",
            "excerpt": "Departmental lab account under Indian Institute of Science (IISc).",
        },
        {
            "external_id": "ZOH-1004",
            "preferred_entity_id": "acct-orbit",
            "name": "OrbitWorks Automation Pvt Ltd",
            "legal_entity": "OrbitWorks Automation Private Limited",
            "parent_name": "",
            "gstin": "33ORBIT7712N1Z4",
            "email": "suresh@orbitworks.in",
            "phone": "+91 98401 33445",
            "city": "Chennai",
            "state": "TN",
            "pincode": "600113",
            "sector": "Industrial Automation",
            "owner_id": "rohan",
            "owner_name": "Rohan Deshmukh",
            "ingested_at": "2025-09-20",
            "valid_from": "2025-09-20",
            "excerpt": "Zoho CRM account for OrbitWorks Automation Pvt Ltd in Chennai.",
        },
        {
            "external_id": "ZOH-1005",
            "preferred_entity_id": "acct-iitm",
            "name": "IIT Madras Centre for Autonomy",
            "legal_entity": "Indian Institute of Technology Madras",
            "parent_name": "IIT Madras",
            "gstin": "33AAATI9901P1Z2",
            "email": "autonomy@iitm.ac.in",
            "phone": "+91 44 2257 8000",
            "city": "Chennai",
            "state": "TN",
            "pincode": "600036",
            "sector": "University Lab",
            "owner_id": "vikram",
            "owner_name": "Vikram Rao",
            "ingested_at": "2025-11-03",
            "valid_from": "2025-11-03",
            "excerpt": "IIT Madras Centre for Autonomy procurement record.",
        },
        {
            "external_id": "ZOH-1006",
            "preferred_entity_id": "acct-nova",
            "name": "NovaBotics India Pvt Ltd",
            "legal_entity": "NovaBotics India Private Limited",
            "parent_name": "",
            "gstin": "27NOVAB5510Q1Z7",
            "email": "ops@novabotics.in",
            "phone": "+91 98220 77881",
            "city": "Pune",
            "state": "MH",
            "pincode": "411045",
            "sector": "Robotics OEM",
            "owner_id": "rohan",
            "owner_name": "Rohan Deshmukh",
            "ingested_at": "2026-04-02",
            "valid_from": "2026-04-02",
            "excerpt": "Zoho CRM account for NovaBotics India Pvt Ltd (no public signal coverage).",
        },
        # Two unrelated companies with near-identical names and different GSTINs in the same city (Bengaluru)
        {
            "external_id": "ZOH-1007",
            "preferred_entity_id": "acct-zenith-a",
            "name": "Zenith Robotics Pvt Ltd",
            "legal_entity": "Zenith Robotics Private Limited",
            "parent_name": "",
            "gstin": "29ZENIT1111A1Z1",
            "email": "founders@zenithrobotics.in",
            "phone": "+91 99001 11111",
            "city": "Bengaluru",
            "state": "KA",
            "pincode": "560001",
            "sector": "Robotics OEM",
            "owner_id": "meera",
            "owner_name": "Meera Krishnan",
            "ingested_at": "2026-05-10",
            "valid_from": "2026-05-10",
            "excerpt": "Zenith Robotics Pvt Ltd, MG Road Bengaluru.",
        },
        {
            "external_id": "ZOH-1008",
            "preferred_entity_id": "acct-zenith-b",
            "name": "Zenith Robotics India LLP",
            "legal_entity": "Zenith Robotics India LLP",
            "parent_name": "",
            "gstin": "29ZENIT9999B1Z2",
            "email": "contact@zenithindia.co.in",
            "phone": "+91 99002 22222",
            "city": "Bengaluru",
            "state": "KA",
            "pincode": "560100",
            "sector": "Industrial Automation",
            "owner_id": "rohan",
            "owner_name": "Rohan Deshmukh",
            "ingested_at": "2026-05-12",
            "valid_from": "2026-05-12",
            "excerpt": "Zenith Robotics India LLP, Electronic City Bengaluru (unrelated GSTIN).",
        },
    ]
    cities_by_state = {
        "KA": ("Bengaluru", "5600"),
        "TN": ("Chennai", "6000"),
        "MH": ("Pune", "4110"),
        "TG": ("Hyderabad", "5000"),
    }
    for i in range(1, 15):
        st = rng.choice(["KA", "TN", "MH", "TG"])
        city, pin_pref = cities_by_state[st]
        code = {"KA": "29", "TN": "33", "MH": "27", "TG": "36"}[st]
        zoho_rows.append({
            "external_id": f"ZOH-{2000 + i}",
            "preferred_entity_id": f"acct-syn-{i:02d}",
            "name": f"SynthBotics Unit {i:02d} Pvt Ltd",
            "legal_entity": f"SynthBotics Unit {i:02d} Private Limited",
            "parent_name": "",
            "gstin": f"{code}SYNBT{1000+i}A1Z{i%9+1}",
            "email": f"buyer{i}@synthbotics{i}.in",
            "phone": f"+91 98100 {10000+i}",
            "city": city,
            "state": st,
            "pincode": f"{pin_pref}{10+i:02d}",
            "sector": rng.choice(["Robotics OEM", "Industrial Automation", "Autonomous Drones"]),
            "owner_id": rng.choice(["meera", "rohan"]),
            "owner_name": rng.choice(["Meera Krishnan", "Rohan Deshmukh"]),
            "ingested_at": f"2026-{rng.randint(1,9):02d}-{rng.randint(10,25):02d}",
            "valid_from": f"2026-{rng.randint(1,9):02d}-{rng.randint(10,25):02d}",
            "excerpt": f"Synthetic Zoho CRM account #{i} for scale testing.",
        })

    with (data_dir / "zoho_accounts.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(zoho_rows[0].keys()))
        writer.writeheader()
        writer.writerows(zoho_rows)
    counts["zoho_accounts"] = len(zoho_rows)

    # 4. storefront_orders.csv (includes Acme appearing 3 more ways: two storefront emails + ERP legal name with GSTIN, plus ~90 synthetic orders)
    store_rows = [
        # Acme way 2: Storefront email 1 (Dev Menon)
        {
            "external_id": "STR-3001",
            "name": "Acme Robotics Bengaluru",
            "gstin": "29ABCDE1234F1Z5",
            "email": "dev.menon@acmerobotics.in",
            "phone": "+91 98450 11223",
            "city": "Bengaluru",
            "state": "KA",
            "pincode": "560038",
            "sku_id": "SKU-JET-ORIN-NX16",
            "sku_name": "Jetson Orin NX 16GB Dev Kit",
            "category": "Jetson",
            "qty": 6,
            "amount_inr_lakhs": 4.71,
            "order_date": "2026-08-14",
            "ingested_at": "2026-08-14",
            "excerpt": "Storefront checkout by Dev Menon (dev.menon@acmerobotics.in) for 6x Jetson Orin NX.",
        },
        # Acme way 3: Storefront email 2 (Procurement)
        {
            "external_id": "STR-3002",
            "name": "Dev Menon (Checkout)",
            "gstin": "",
            "email": "procurement@acmerobotics.in",
            "phone": "9845011223",
            "city": "Bengaluru",
            "state": "KA",
            "pincode": "560038",
            "sku_id": "SKU-CAR-ORIN-PRO",
            "sku_name": "ThinkCarrier Orin NX Industrial Carrier",
            "category": "Carrier",
            "qty": 4,
            "amount_inr_lakhs": 0.98,
            "order_date": "2026-09-22",
            "ingested_at": "2026-09-22",
            "excerpt": "Storefront order via procurement@acmerobotics.in (matched by corporate domain + phone).",
        },
        # Acme way 4: ERP-style legal name with GSTIN
        {
            "external_id": "ERP-4001",
            "name": "ACME ROBOTICS PRIVATE LIMITED",
            "gstin": "29ABCDE1234F1Z5",
            "email": "ap@acmerobotics.in",
            "phone": "+91 98450 11223",
            "city": "Bengaluru",
            "state": "KA",
            "pincode": "560038",
            "sku_id": "SKU-SEN-LIDAR-3D",
            "sku_name": "RoboScan 3D 32-Beam Solid-State LiDAR",
            "category": "LiDAR",
            "qty": 2,
            "amount_inr_lakhs": 2.24,
            "order_date": "2026-10-18",
            "ingested_at": "2026-10-18",
            "excerpt": "ERP invoice INV-2026-884 for 2x RoboScan 3D LiDAR.",
        },
        # Vayu Drones orders
        {
            "external_id": "STR-3003",
            "name": "Vayu Drones",
            "gstin": "29VAYUD4421M1Z8",
            "email": "arjun@vayudrones.in",
            "phone": "+91 98801 55442",
            "city": "Bengaluru",
            "state": "KA",
            "pincode": "560064",
            "sku_id": "SKU-JET-AGX-64",
            "sku_name": "Jetson AGX Orin 64GB Dev Kit",
            "category": "Jetson",
            "qty": 3,
            "amount_inr_lakhs": 5.85,
            "order_date": "2026-09-05",
            "ingested_at": "2026-09-05",
            "excerpt": "Vayu Drones purchased 3x Jetson AGX Orin 64GB Dev Kit.",
        },
        # OrbitWorks orders
        {
            "external_id": "STR-3004",
            "name": "OrbitWorks Automation Pvt Ltd",
            "gstin": "33ORBIT7712N1Z4",
            "email": "suresh@orbitworks.in",
            "phone": "+91 98401 33445",
            "city": "Chennai",
            "state": "TN",
            "pincode": "600113",
            "sku_id": "SKU-JET-ORIN-NX16",
            "sku_name": "Jetson Orin NX 16GB Dev Kit",
            "category": "Jetson",
            "qty": 5,
            "amount_inr_lakhs": 3.92,
            "order_date": "2026-10-08",
            "ingested_at": "2026-10-08",
            "excerpt": "OrbitWorks Automation ordered 5x Jetson Orin NX 16GB Dev Kit.",
        },
        # IISc order
        {
            "external_id": "STR-3005",
            "name": "IISc Autonomous Systems Lab 4",
            "gstin": "29AAATI0012K1Z1",
            "email": "prof.rao@iisc.ac.in",
            "phone": "+91 80 2293 2000",
            "city": "Bengaluru",
            "state": "KA",
            "pincode": "560012",
            "sku_id": "SKU-JET-AGX-64",
            "sku_name": "Jetson AGX Orin 64GB Dev Kit",
            "category": "Jetson",
            "qty": 2,
            "amount_inr_lakhs": 3.90,
            "order_date": "2026-08-29",
            "ingested_at": "2026-08-29",
            "excerpt": "IISc Lab 4 purchased 2x Jetson AGX Orin 64GB.",
        },
        # IITM order
        {
            "external_id": "STR-3006",
            "name": "IIT Madras Centre for Autonomy",
            "gstin": "33AAATI9901P1Z2",
            "email": "autonomy@iitm.ac.in",
            "phone": "+91 44 2257 8000",
            "city": "Chennai",
            "state": "TN",
            "pincode": "600036",
            "sku_id": "SKU-CAR-ORIN-PRO",
            "sku_name": "ThinkCarrier Orin NX Industrial Carrier",
            "category": "Carrier",
            "qty": 4,
            "amount_inr_lakhs": 0.98,
            "order_date": "2026-09-14",
            "ingested_at": "2026-09-14",
            "excerpt": "IIT Madras Centre for Autonomy ordered 4x ThinkCarrier Orin NX.",
        },
        # NovaBotics order (no public coverage -> data gap in territory)
        {
            "external_id": "STR-3007",
            "name": "NovaBotics India Pvt Ltd",
            "gstin": "27NOVAB5510Q1Z7",
            "email": "ops@novabotics.in",
            "phone": "+91 98220 77881",
            "city": "Pune",
            "state": "MH",
            "pincode": "411045",
            "sku_id": "SKU-JET-ORIN-NX16",
            "sku_name": "Jetson Orin NX 16GB Dev Kit",
            "category": "Jetson",
            "qty": 2,
            "amount_inr_lakhs": 1.57,
            "order_date": "2026-10-12",
            "ingested_at": "2026-10-12",
            "excerpt": "NovaBotics India ordered 2x Jetson Orin NX 16GB.",
        },
    ]

    # Add 80 synthetic storefront orders across SynthBotics units
    for j in range(1, 81):
        unit_idx = (j % 14) + 1
        sku = rng.choice(products[:6])
        qty = rng.randint(1, 6)
        month = rng.randint(6, 11)
        day = rng.randint(1, 28)
        st = zoho_rows[7 + unit_idx]["state"]
        code = {"KA": "29", "TN": "33", "MH": "27", "TG": "36"}[st]
        store_rows.append({
            "external_id": f"STR-{3100+j}",
            "name": f"SynthBotics Unit {unit_idx:02d} Pvt Ltd",
            "gstin": f"{code}SYNBT{1000+unit_idx}A1Z{unit_idx%9+1}",
            "email": f"buyer{unit_idx}@synthbotics{unit_idx}.in",
            "phone": f"+91 98100 {10000+unit_idx}",
            "city": cities_by_state[st][0],
            "state": st,
            "pincode": f"{cities_by_state[st][1]}{10+unit_idx:02d}",
            "sku_id": sku["id"],
            "sku_name": sku["name"],
            "category": "Jetson" if "JET" in sku["id"] else ("Carrier" if "CAR" in sku["id"] else "LiDAR"),
            "qty": qty,
            "amount_inr_lakhs": round(sku["price_inr"] * qty / 100000.0, 2),
            "order_date": f"2026-{month:02d}-{day:02d}",
            "ingested_at": f"2026-{month:02d}-{day:02d}",
            "excerpt": f"Synthetic storefront order #{j} for {sku['name']}.",
        })

    with (data_dir / "storefront_orders.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(store_rows[0].keys()))
        writer.writeheader()
        writer.writerows(store_rows)
    counts["storefront_orders"] = len(store_rows)

    # 5. indiamart_enquiries.json (SIMULATED: Acme way 5 "ACME ROBO" + conflicting HQ city Pune, MH + OrbitWorks enquiry)
    indiamart_items = [
        {
            "external_id": "IM-9001",
            "name": "ACME ROBO",
            "gstin": "",
            "email": "rfq@acmerobotics.in",
            "phone": "+91 98450 11223",
            "city": "Pune",
            "state": "MH",
            "pincode": "560038",
            "ingested_at": "2026-12-10",
            "valid_from": "2026-12-10",
            "summary": "RFQ for 15x ThermalShield IP65 CNC Aluminium Enclosures for AMR fleet.",
            "history_snippet": "Matched to Acme Robotics via corporate domain + phone; lists Pune assembly branch as HQ.",
            "excerpt": "IndiaMART (SIMULATED) RFQ IM-9001 from ACME ROBO requesting 15x IP65 enclosures (lists Pune, MH).",
        },
        {
            "external_id": "IM-9002",
            "name": "OrbitWorks Automation",
            "gstin": "",
            "email": "suresh@orbitworks.in",
            "phone": "+91 98401 33445",
            "city": "Chennai",
            "state": "TN",
            "pincode": "600113",
            "ingested_at": "2026-12-11",
            "valid_from": "2026-12-11",
            "summary": "Enquiry for 8x ThinkCarrier Orin NX Industrial Carrier boards.",
            "history_snippet": "Matches OrbitWorks Automation Pvt Ltd (Open quote Q-8821).",
            "excerpt": "IndiaMART (SIMULATED) RFQ IM-9002 from OrbitWorks Automation.",
        },
    ]
    for k in range(1, 16):
        indiamart_items.append({
            "external_id": f"IM-{9100+k}",
            "name": f"SynthBotics Unit {(k%14)+1:02d}",
            "gstin": "",
            "email": f"buyer{(k%14)+1}@synthbotics{(k%14)+1}.in",
            "phone": f"+91 98100 {10000+(k%14)+1}",
            "city": "Bengaluru",
            "state": "KA",
            "pincode": "560011",
            "ingested_at": "2026-12-09",
            "valid_from": "2026-12-09",
            "summary": f"Simulated IndiaMART enquiry #{k} for Jetson Orin accessories.",
            "history_snippet": "Simulated IndiaMART intake.",
            "excerpt": f"IndiaMART (SIMULATED) synthetic enquiry #{k}.",
        })
    (data_dir / "indiamart_enquiries.json").write_text(json.dumps(indiamart_items, indent=2), encoding="utf-8")
    counts["indiamart_enquiries"] = len(indiamart_items)

    # 6. gem_enquiries.json (SIMULATED: includes ambiguous pair in review band!)
    gem_items = [
        {
            "external_id": "GEM-5001",
            "name": "Orbit Works Autonomous Lab",
            "gstin": "",
            "email": "tenders@orbit-autolab.in",
            "phone": "",
            "city": "Chennai",
            "state": "TN",
            "pincode": "600113",
            "ingested_at": "2026-12-08",
            "valid_from": "2026-12-08",
            "excerpt": "GeM (SIMULATED) tender enquiry by Orbit Works Autonomous Lab in Chennai (pincode 600113).",
        },
        {
            "external_id": "GEM-5002",
            "name": "IISc Autonomous Systems Lab 4",
            "gstin": "29AAATI0012K1Z1",
            "email": "prof.rao@iisc.ac.in",
            "phone": "",
            "city": "Bengaluru",
            "state": "KA",
            "pincode": "560012",
            "ingested_at": "2026-12-05",
            "valid_from": "2026-12-05",
            "excerpt": "GeM (SIMULATED) bid GEM/2026/B/44190 for edge AI compute.",
        },
    ]
    (data_dir / "gem_enquiries.json").write_text(json.dumps(gem_items, indent=2), encoding="utf-8")
    counts["gem_enquiries"] = len(gem_items)

    # 7. public_evidence.json (SIMULATED: funding, hiring, grants + net-new orgs)
    pub_items = [
        {
            "source_id": "sample-news-014",
            "source_type": "Public News",
            "account_id": "acct-acme",
            "category": "funding",
            "predicate": "funding_round",
            "object_value": "Series A $4.2M",
            "statement": "Acme Robotics raised $4.2M Series A to scale warehouse AMR production in Bengaluru.",
            "excerpt": "Bengaluru-based Acme Robotics announced a $4.2M Series A round led by deep-tech funds to expand autonomous mobile robot assembly.",
            "valid_from": "2026-10-20",
            "ingested_at": "2026-11-05",
            "licence_note": "Synthetic sample news feed (SIMULATED)",
            "is_net_new": False,
        },
        {
            "source_id": "sample-careers-009",
            "source_type": "Careers Feed",
            "account_id": "acct-acme",
            "category": "hiring",
            "predicate": "hiring_robotics",
            "object_value": "4 ROS2 / Embedded roles",
            "statement": "Hiring 4 Senior ROS2 & Embedded Jetson Engineers for production fleet bring-up.",
            "excerpt": "Open roles: Senior ROS2 Navigation Engineer, Embedded Linux/Jetson BSP Lead, Thermal Mechanical Engineer (Bengaluru).",
            "valid_from": "2026-11-18",
            "ingested_at": "2026-11-20",
            "licence_note": "Synthetic sample careers feed (SIMULATED)",
            "is_net_new": False,
        },
        {
            "source_id": "sample-news-021",
            "source_type": "Public News",
            "account_id": "acct-vayu",
            "category": "funding",
            "predicate": "funding_round",
            "object_value": "Pre-Series A $2.1M",
            "statement": "Vayu Drones closed $2.1M Pre-Series A for autonomous agricultural & inspection UAVs.",
            "excerpt": "Vayu Drones secured $2.1M to scale autonomous BVLOS inspection drones at Yelahanka.",
            "valid_from": "2026-10-28",
            "ingested_at": "2026-11-02",
            "licence_note": "Synthetic sample news feed (SIMULATED)",
            "is_net_new": False,
        },
        {
            "source_id": "sample-careers-012",
            "source_type": "Careers Feed",
            "account_id": "acct-vayu",
            "category": "hiring",
            "predicate": "hiring_robotics",
            "object_value": "3 Perception / PX4 roles",
            "statement": "Hiring 3 Computer Vision & PX4 Autonomy Engineers in Bengaluru.",
            "excerpt": "Vayu Drones careers: Stereo Vision Engineer (GMSL2/Jetson), PX4 Flight Control Lead.",
            "valid_from": "2026-11-12",
            "ingested_at": "2026-11-15",
            "licence_note": "Synthetic sample careers feed (SIMULATED)",
            "is_net_new": False,
        },
        {
            "source_id": "sample-gem-003",
            "source_type": "GeM (Simulated)",
            "account_id": "acct-iisc",
            "category": "tender",
            "predicate": "research_grant",
            "object_value": "DST Robotics Grant ₹1.8Cr",
            "statement": "Awarded ₹1.8 Cr DST Autonomous Systems Lab expansion grant (SIMULATED).",
            "excerpt": "Department of Science & Technology grant allocation for IISc Autonomous Systems Lab 4.",
            "valid_from": "2026-10-05",
            "ingested_at": "2026-10-12",
            "licence_note": "Synthetic sample grant feed (SIMULATED)",
            "is_net_new": False,
        },
        {
            "source_id": "sample-careers-018",
            "source_type": "Careers Feed",
            "account_id": "acct-orbit",
            "category": "hiring",
            "predicate": "hiring_robotics",
            "object_value": "2 Industrial Robotics roles",
            "statement": "OrbitWorks hiring 2 Embedded Carrier & PLC Integration Engineers in Chennai.",
            "excerpt": "OrbitWorks Automation careers page lists Embedded Hardware Engineer (Jetson/CAN-FD).",
            "valid_from": "2026-11-01",
            "ingested_at": "2026-11-04",
            "licence_note": "Synthetic sample careers feed (SIMULATED)",
            "is_net_new": False,
        },
        # Net-new organisations (not in CRM)
        {
            "source_id": "sample-news-030",
            "source_type": "Public News",
            "org_name": "Kaveri Autonomous Marine Pvt Ltd",
            "org_type": "Startup",
            "state": "TN",
            "city": "Chennai",
            "parent_org": None,
            "statement": "Raised ₹6.5 Cr Seed round for autonomous port-inspection USVs.",
            "excerpt": "Chennai-based Kaveri Autonomous Marine raised ₹6.5 Cr to build Jetson-powered surface vessels.",
            "valid_from": "2026-11-22",
            "ingested_at": "2026-11-25",
            "relevance_reason": "Building maritime autonomous vessels needing rugged Orin carrier + IP65 enclosures.",
            "lookalike_account_id": "acct-vayu",
            "licence_note": "Synthetic sample news feed (SIMULATED)",
            "is_net_new": True,
        },
        {
            "source_id": "sample-news-031",
            "source_type": "Public News",
            "org_name": "Deccan AgriBots Pvt Ltd",
            "org_type": "OEM",
            "state": "TG",
            "city": "Hyderabad",
            "parent_org": None,
            "statement": "Hiring 5 ROS2 & Perception Engineers for orchard spraying rovers.",
            "excerpt": "Hyderabad-based Deccan AgriBots expanding autonomy team after T-Hub cohort.",
            "valid_from": "2026-11-28",
            "ingested_at": "2026-12-01",
            "relevance_reason": "Requires ruggedized Jetson Orin NX + StereoDepth GMSL2 cameras for outdoor rovers.",
            "lookalike_account_id": "acct-acme",
            "licence_note": "Synthetic sample careers feed (SIMULATED)",
            "is_net_new": True,
        },
        {
            "source_id": "sample-gem-008",
            "source_type": "GeM (Simulated)",
            "org_name": "IIT Bombay Robotics & Vision Centre",
            "org_type": "University",
            "state": "MH",
            "city": "Mumbai",
            "parent_org": "IIT Bombay",
            "statement": "Published ₹92L GeM tender for edge AI compute & 3D LiDAR testbed.",
            "excerpt": "IIT Bombay Robotics & Vision Centre tender for multi-sensor SLAM testbed.",
            "valid_from": "2026-12-02",
            "ingested_at": "2026-12-04",
            "relevance_reason": "Matches IISc Lab 4 and IIT Madras Centre for Autonomy buying profile.",
            "lookalike_account_id": "acct-iisc",
            "licence_note": "Synthetic sample GeM feed (SIMULATED)",
            "is_net_new": True,
        },
    ]
    # Add 20 synthetic public evidence items for SynthBotics units
    for m in range(1, 15):
        pub_items.append({
            "source_id": f"sample-syn-{m:03d}",
            "source_type": "Careers Feed" if m % 2 == 0 else "Public News",
            "account_id": f"acct-syn-{m:02d}",
            "category": "hiring" if m % 2 == 0 else "funding",
            "predicate": "hiring_robotics" if m % 2 == 0 else "funding_round",
            "object_value": "2 ROS2 roles" if m % 2 == 0 else "Seed $1.2M",
            "statement": f"SynthBotics Unit {m:02d} {'hiring 2 ROS2 engineers' if m % 2 == 0 else 'raised $1.2M seed'} (SIMULATED).",
            "excerpt": f"Synthetic public evidence for SynthBotics Unit {m:02d}.",
            "valid_from": "2026-11-01",
            "ingested_at": "2026-11-05",
            "licence_note": "Synthetic sample feed (SIMULATED)",
            "is_net_new": False,
        })

    (data_dir / "public_evidence.json").write_text(json.dumps(pub_items, indent=2), encoding="utf-8")
    counts["public_evidence"] = len(pub_items)
    return counts


def seed_database(db_path: Path | None = None, data_dir: Path = DATA_DIR) -> dict:
    generate_synthetic_data_files(data_dir)
    reset_db(db_path)

    with db_session(db_path) as conn:
        ingest_summary = ingest_all_seed_files(conn, data_dir)

        # Contacts (including Rohan Kulkarni whose job end happened 2026-03-10 and was learned 27 days later on 2026-04-06)
        contacts = [
            ("CNT-01", "acct-acme", "Dev Menon", "VP Engineering", "Engineering", "dev.menon@acmerobotics.in", "Email", 14, "2026-12-08", "2025-01-15", None, None, "active", "CLM-ORD-EP-Storefront_ERP-STR-3001"),
            ("CNT-02", "acct-acme", "Kavita Rao", "Head of R&D", "R&D", "kavita@acmerobotics.in", "WhatsApp", 8, "2026-11-29", "2025-03-01", None, None, "active", None),
            ("CNT-03", "acct-acme", "Sandeep Joshi", "Plant Operations Lead", "Operations", "sandeep@acmerobotics.in", "Phone", 5, "2026-11-14", "2025-05-10", None, None, "active", None),
            ("CNT-04", "acct-acme", "Rohan Kulkarni", "Former Procurement Manager", "Procurement", "rohan.k@acmerobotics.in", "Email", 6, "2026-03-04", "2025-02-01", "2026-03-10", "2026-04-06", "left", "CLM-CNT-ROHAN"),
            ("CNT-05", "acct-vayu", "Arjun Nair", "Co-Founder & CTO", "Engineering", "arjun@vayudrones.in", "Email", 9, "2026-12-03", "2026-02-10", None, None, "active", None),
            ("CNT-06", "acct-iisc", "Prof. Arvind Rao", "Principal Investigator", "R&D", "prof.rao@iisc.ac.in", "Email", 11, "2026-12-06", "2025-06-12", None, None, "active", None),
            ("CNT-07", "acct-orbit", "Suresh Babu", "Director of Automation", "Management", "suresh@orbitworks.in", "Phone", 7, "2026-12-09", "2025-09-20", None, None, "active", None),
            ("CNT-08", "acct-iitm", "Dr. Nandini S.", "Centre Coordinator", "R&D", "autonomy@iitm.ac.in", "Email", 4, "2026-11-25", "2025-11-03", None, None, "active", None),
        ]
        for c in contacts:
            conn.execute(
                """
                INSERT OR IGNORE INTO contacts (
                    id, account_id, name, title, role, email, channel, interactions_count,
                    last_interaction, valid_from, valid_to, ingested_ended_at, status, claim_id
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                c,
            )

        # Claim for Rohan Kulkarni's 27-day delayed departure
        _insert_claim(
            conn,
            claim_id="CLM-CNT-ROHAN",
            account_id="acct-acme",
            source_identity_id=None,
            category="buying-group",
            statement="Rohan Kulkarni left Acme Robotics on 10 Mar 2026 (email bounce detected 06 Apr 2026, +27d lag).",
            predicate="contact_status",
            object_value="left:2026-03-10",
            claim_class="INTERNAL",
            valid_from="2026-03-10",
            valid_to="2026-03-10",
            ingested_at="2026-04-06",
            sources=[{
                "id": "src-bounce-rohan",
                "type": "Email / RFQ",
                "recordRef": "SMTP-550-ROHAN",
                "authority": "high",
                "fetchedAt": "2026-04-06",
                "excerpt": "550 5.1.1 User unknown: rohan.k@acmerobotics.in (departure confirmed 10 Mar 2026).",
                "simulated": False,
            }],
        )

        # Quotes
        conn.execute(
            """
            INSERT OR IGNORE INTO quotes (id, account_id, sku_summary, created_at, age_days, status, amount_inr_lakhs, claim_id)
            VALUES ('Q-8821', 'acct-orbit', '8x ThinkCarrier Orin NX Industrial Carrier', '2026-11-24', 18, 'open', 1.96, 'CLM-ORD-EP-Storefront_ERP-STR-3004')
            """
        )

        # Support Tickets (RMA-4821 open >7 days on acct-acme!)
        _insert_claim(
            conn,
            claim_id="CLM-RMA-4821",
            account_id="acct-acme",
            source_identity_id=None,
            category="support",
            statement="RMA-4821 opened 01 Dec 2026 (11 days open): 2x Jetson Orin NX thermal throttling under load.",
            predicate="support_ticket",
            object_value="RMA-4821:open",
            claim_class="INTERNAL",
            valid_from="2026-12-01",
            ingested_at="2026-12-01",
            sources=[{
                "id": "src-rma-4821",
                "type": "Support Desk",
                "recordRef": "RMA-4821",
                "authority": "high",
                "fetchedAt": "2026-12-01",
                "excerpt": "Customer reported thermal throttling at 65C ambient on 2x Orin NX Dev Kits; replacement pending.",
                "simulated": False,
            }],
        )
        conn.execute(
            """
            INSERT OR IGNORE INTO support_tickets (id, account_id, type, summary, opened_at, closed_at, age_days, severity, status, owner, claim_id)
            VALUES ('RMA-4821', 'acct-acme', 'RMA', '2x Jetson Orin NX Dev Kit thermal throttling under continuous SLAM load; awaiting replacement.', '2026-12-01', NULL, 11, 'P2', 'open', 'Karthik Nair', 'CLM-RMA-4821')
            """
        )
        conn.execute(
            """
            INSERT OR IGNORE INTO support_tickets (id, account_id, type, summary, opened_at, closed_at, age_days, severity, status, owner, claim_id)
            VALUES ('RMA-4902', 'acct-iisc', 'Warranty', 'Calibration certificate request for StereoDepth camera.', '2026-12-09', NULL, 3, 'P3', 'open', 'Karthik Nair', 'CLM-ORD-EP-Storefront_ERP-STR-3005')
            """
        )

        # Hypothesis claims + Deterministic Next-Need Signals
        signal_defs = [
            ("SIG-ACME-01", "acct-acme", "ThermalShield IP65 CNC Aluminium Enclosure (15-20 units)", "IP65 Enclosures", "High", 4, "SKU-CAR-ORIN-PRO", ["SKU-ENC-IP65-AL", "SKU-JET-ORIN-PROD"], "RULE-C204", "Acme purchased Jetson Orin NX + Carriers + LiDAR and raised $4.2M Series A for AMR production; IP65 enclosure is the next hardware stage.", "Confirm AMR chassis dimensions and thermal dissipation target with Dev Menon.", "Disprove if Acme is fabricating enclosures in-house."),
            ("SIG-VAYU-01", "acct-vayu", "ThinkCarrier AGX Rugged Baseboard + GMSL2 Stereo Camera", "AGX Carrier + Stereo", "High", 10, "SKU-JET-AGX-64", ["SKU-CAR-AGX-IND", "SKU-SEN-CAM-GMSL"], "RULE-A501", "Vayu Drones holds AGX Orin 64GB Dev Kits and is hiring Computer Vision/GMSL2 engineers after $2.1M Pre-Series A.", "Verify FAKRA-to-M12 harness length for Yelahanka airframe.", "Disprove if Vayu selected custom carrier PCB."),
            ("SIG-ORBIT-01", "acct-orbit", "ThinkCarrier Orin NX Industrial Carrier + 3D LiDAR", "Industrial Carrier", "Medium-High", 1, "SKU-JET-ORIN-NX16", ["SKU-CAR-ORIN-PRO", "SKU-SEN-LIDAR-3D"], "RULE-J401", "OrbitWorks ordered 5x Orin NX Dev Kits, has an open quote Q-8821, and is hiring CAN-FD embedded engineers.", "Confirm CAN-FD baud rate & DIN-rail mounting requirement with Suresh Babu.", "Disprove if Q-8821 was lost to competitor."),
            ("SIG-IISC-01", "acct-iisc", "ThinkCarrier AGX Rugged Baseboard", "AGX Rugged Carrier", "Medium", 14, "SKU-JET-AGX-64", ["SKU-CAR-AGX-IND"], "RULE-A501", "IISc Lab 4 received ₹1.8 Cr DST grant and owns AGX Orin Dev Kits.", "Check if lab testbed requires ruggedised carrier before Q1 procurement.", "Disprove if lab remains benchtop-only."),
        ]
        for sid, aid, pneed, stag, conf, fresh, src_sku, compat_skus, rule_code, hyp_txt, confirm_t, disprove_t in signal_defs:
            owned, cur_st, nxt_st = derive_progression_stages(conn, aid)
            int_claims = [r["id"] for r in conn.execute("SELECT id FROM claims WHERE account_id = ? AND claim_class = 'INTERNAL' LIMIT 2", (aid,)).fetchall()]
            pub_claims = [r["id"] for r in conn.execute("SELECT id FROM claims WHERE account_id = ? AND claim_class = 'PUBLIC' LIMIT 2", (aid,)).fetchall()]
            clm_hyp_id = f"CLM-HYP-{sid}"
            _insert_claim(
                conn,
                claim_id=clm_hyp_id,
                account_id=aid,
                source_identity_id=None,
                category="hypothesis",
                statement=hyp_txt,
                predicate="next_need_hypothesis",
                object_value=pneed,
                claim_class="HYPOTHESIS",
                valid_from=REFERENCE_TODAY,
                ingested_at=REFERENCE_TODAY,
                sources=[{
                    "id": f"src-{sid}",
                    "type": "Human Correction",
                    "recordRef": rule_code,
                    "authority": "medium",
                    "fetchedAt": REFERENCE_TODAY,
                    "excerpt": f"Derived from progression stage ({cur_st} -> {nxt_st}) and compatibility {rule_code}.",
                    "simulated": False,
                }],
                verify_step=confirm_t,
                related_sku_id=compat_skus[0],
            )
            conn.execute(
                """
                INSERT OR IGNORE INTO signals (
                    id, account_id, predicted_need, short_tag, confidence, freshness_days,
                    current_stage, next_stage, owned_stages_json, internal_claim_ids_json,
                    public_claim_ids_json, hypothesis_text, compatible_rule_id, compatible_sku_ids_json,
                    confirm_criteria, disprove_criteria, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
                """,
                (
                    sid, aid, pneed, stag, conf, fresh, cur_st, nxt_st,
                    json.dumps(owned), json.dumps(int_claims), json.dumps(pub_claims),
                    hyp_txt, rule_code, json.dumps(compat_skus), confirm_t, disprove_t,
                ),
            )

        # Reversible False Merge Trap M-0392 (Acme Robotics Pvt Ltd + Acme Automation Traders)
        # Stored as an active entity_link so /merges/M-0392/reverse can cleanly reverse it!
        conn.execute(
            """
            INSERT OR IGNORE INTO episodes (id, source_system, source_record_id, raw_payload_json, simulated, ingested_at)
            VALUES ('EP-TRAP-S88', 'Storefront ERP', 'STORE-S88', ?, 0, '2026-11-10')
            """,
            (json.dumps({"name": "Acme Automation Traders", "gstin": "27XYZAB9912K1Z3", "city": "Pune", "state": "MH"}),),
        )
        conn.execute(
            """
            INSERT OR IGNORE INTO source_identities (
                id, entity_id, episode_id, source, external_id, display_name,
                normalised_name, gstin, email, email_domain, phone, city, state,
                pincode, match_basis, confidence, status, simulated, created_at
            ) VALUES (
                'si-trap-s88', 'acct-acme', 'EP-TRAP-S88', 'Storefront ERP', 'STORE-S88',
                'Acme Automation Traders (Flagged Trap)', 'acme automation traders',
                '27XYZAB9912K1Z3', 'orders@acmeautomation.in', 'acmeautomation.in', '',
                'Pune', 'MH', '411001', 'Name token "Acme" (Flagged False Merge)', 0.68,
                'under-review', 0, '2026-11-10'
            )
            """
        )
        conn.execute(
            """
            INSERT OR IGNORE INTO entity_links (
                id, canonical_entity_id, merged_entity_id, source_identity_id,
                method, confidence, match_evidence_json, flagged_by, flagged_at, flagged_reason,
                created_at, status
            ) VALUES (
                'M-0392', 'acct-acme', 'acct-acme-traders', 'si-trap-s88',
                'Auto (Tier 1)', 0.68, ?, 'Meera Krishnan', '2026-12-11',
                'Distinct GSTIN (27XYZAB9912K1Z3 vs 29ABCDE1234F1Z5) & different PAN/State (MH vs KA).',
                '2026-11-10', 'active'
            )
            """,
            (json.dumps([
                {"feature": "Name Token Similarity", "detail": "Shared token 'Acme'", "weight": 0.42},
                {"feature": "GSTIN / PAN Check", "detail": "27XYZAB9912K1Z3 != 29ABCDE1234F1Z5", "weight": -0.90},
            ]),),
        )

        # Saved territory queries
        saved = [
            ("SQ-01", "KA/TN Jetson & LiDAR buyers with recent funding or hiring (no open quote)", "Show companies in KA or TN that bought Jetson or LiDAR in the last 6 months, raised funding or hired robotics engineers recently, and have no open quote in 45 days"),
            ("SQ-02", "Funded autonomous drone & robotics OEMs in Karnataka", "Find robotics and drone companies in KA with recent funding or hiring"),
        ]
        for sq_id, sq_name, sq_text in saved:
            conn.execute(
                "INSERT OR IGNORE INTO saved_queries (id, name, query_text, filters_json, created_at) VALUES (?, ?, ?, '{}', ?)",
                (sq_id, sq_name, sq_text, REFERENCE_TODAY),
            )

        # Initial Tasks
        conn.execute(
            """
            INSERT OR IGNORE INTO tasks (id, title, account_id, account_name, assignee_name, due_date, kind, evidence_note, completed)
            VALUES ('TSK-101', 'Resolve RMA-4821 thermal throttling before Q1 enclosure pitch', 'acct-acme', 'Acme Robotics Pvt Ltd', 'Karthik Nair', '2026-12-14', 'support', 'RMA-4821 open 11 days', 0)
            """
        )

        log_audit(
            conn,
            audit_id="AUD-9001",
            timestamp=REFERENCE_TODAY,
            tier="Tier 1",
            actor="Seed Pipeline",
            action="Initialised ThinkGraph knowledge graph from /data synthetic feeds",
            object_ref="system",
            before_obj={},
            after_obj=ingest_summary,
            before_summary="Empty database",
            after_summary="Ingested synthetic CSV/JSON feeds and resolved entities",
        )

    return ingest_summary


if __name__ == "__main__":
    summary = seed_database(DB_PATH, DATA_DIR)
    print(json.dumps(summary, indent=2))
