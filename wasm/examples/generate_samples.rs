//! Deterministic generator for the bundled 1-click sample files in `public/samples/`.
//!
//! Run from `wasm/`:
//!   cargo run --example generate_samples

use std::fs;
use std::path::Path;
use std::sync::Arc;

use apache_avro::{types::Record, Schema as AvroSchema, Writer as AvroWriter};
use arrow_array::{ArrayRef, Float64Array, Int64Array, RecordBatch, StringArray};
use arrow_schema::{DataType, Field, Schema};
use bytes::Bytes;
use dataengutils_engine::{
    avro::inspect_avro,
    parquet::inspect_parquet,
    profile::profile_parquet,
    repair::repair_parquet,
    schema::compare_parquet_schemas,
};
use parquet::arrow::arrow_reader::ParquetRecordBatchReaderBuilder;
use parquet::arrow::ArrowWriter;
use parquet::basic::Compression;
use parquet::file::properties::WriterProperties;

fn write_parquet_groups(schema: Arc<Schema>, groups: &[RecordBatch]) -> Vec<u8> {
    let props = WriterProperties::builder()
        .set_compression(Compression::SNAPPY)
        .set_created_by("DataEngUtils sample".to_string())
        .build();
    let mut buf = Vec::new();
    let mut writer = ArrowWriter::try_new(&mut buf, schema, Some(props)).expect("parquet writer");
    for batch in groups {
        writer.write(batch).expect("write batch");
        writer.flush().expect("flush row group");
    }
    writer.close().expect("close parquet");
    buf
}

fn orders_schema() -> Arc<Schema> {
    Arc::new(Schema::new(vec![
        Field::new("order_id", DataType::Int64, false),
        Field::new("order_date", DataType::Utf8, false),
        Field::new("region", DataType::Utf8, false),
        Field::new("status", DataType::Utf8, false),
        Field::new("amount_usd", DataType::Float64, false),
        Field::new("items", DataType::Int64, false),
        Field::new("discount_code", DataType::Utf8, true),
    ]))
}

/// Deterministic LCG so sample files are byte-for-byte reproducible across runs.
struct Rng(u64);

impl Rng {
    fn next_u32(&mut self) -> u32 {
        self.0 = self.0.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
        (self.0 >> 32) as u32
    }

    fn next_f64(&mut self) -> f64 {
        f64::from(self.next_u32()) / f64::from(u32::MAX)
    }
}

fn build_orders_batch(schema: &Arc<Schema>, group_index: usize, rows: usize, rng: &mut Rng) -> RecordBatch {
    let month = group_index + 1;
    let start_id = 1001 + (group_index * rows) as i64;
    let regions = ["us-east", "us-east", "us-east", "eu-west", "eu-west", "us-west", "us-west", "ap-south"];
    let statuses = [
        "completed", "completed", "completed", "completed", "completed", "completed",
        "shipped", "shipped", "pending", "refunded",
    ];
    let discounts = [Some("LAUNCH20"), Some("VIP10"), Some("SPRING15"), Some("FREESHIP")];

    let mut order_ids = Vec::with_capacity(rows);
    let mut order_dates = Vec::with_capacity(rows);
    let mut region_vals = Vec::with_capacity(rows);
    let mut status_vals = Vec::with_capacity(rows);
    let mut amounts = Vec::with_capacity(rows);
    let mut items = Vec::with_capacity(rows);
    let mut discount_vals: Vec<Option<&str>> = Vec::with_capacity(rows);

    for i in 0..rows {
        let id = start_id + i as i64;
        let day = 1 + (i * 27) / rows;
        order_ids.push(id);
        order_dates.push(format!("2025-{month:02}-{day:02}"));

        let r = regions[(rng.next_u32() as usize) % regions.len()];
        region_vals.push(r);

        let s = statuses[(rng.next_u32() as usize) % statuses.len()];
        status_vals.push(s);

        // Right-skewed order totals ($18 to ~$850) for a realistic histogram.
        let u1 = rng.next_f64();
        let u2 = rng.next_f64();
        let raw = 18.0 + (u1 * u2) * 780.0 + u1 * 90.0;
        let rounded = (raw * 100.0).round() / 100.0;
        amounts.push(rounded);

        let item_count = 1 + ((rng.next_f64().powi(2) * 8.0) as i64);
        items.push(item_count);

        let disc = if rng.next_f64() < 0.36 {
            discounts[(rng.next_u32() as usize) % discounts.len()]
        } else {
            None
        };
        discount_vals.push(disc);
    }

    let columns: Vec<ArrayRef> = vec![
        Arc::new(Int64Array::from(order_ids)),
        Arc::new(StringArray::from(order_dates)),
        Arc::new(StringArray::from(region_vals)),
        Arc::new(StringArray::from(status_vals)),
        Arc::new(Float64Array::from(amounts)),
        Arc::new(Int64Array::from(items)),
        Arc::new(StringArray::from(discount_vals)),
    ];
    RecordBatch::try_new(schema.clone(), columns).expect("orders batch")
}

fn generate_orders_parquet() -> Vec<u8> {
    let schema = orders_schema();
    let mut rng = Rng(0xDEAD_BEEF_CAFE_0001);
    let groups: Vec<RecordBatch> = (0..4)
        .map(|group| build_orders_batch(&schema, group, 50, &mut rng))
        .collect();
    let bytes = write_parquet_groups(schema, &groups);

    // Self-verify against the real engine.
    let inspected = inspect_parquet("orders.parquet", &bytes).expect("inspect orders.parquet");
    assert_eq!(inspected.row_count, 200);
    assert_eq!(inspected.row_group_count, 4);
    let profiled = profile_parquet(&bytes, 0).expect("profile orders.parquet");
    assert_eq!(profiled.total_rows, 200);
    assert!(profiled.columns.iter().any(|c| c.histogram.is_some()));
    assert!(profiled.columns.iter().any(|c| c.null_count > 0));
    bytes
}

fn generate_damaged_parquet() -> Vec<u8> {
    let schema = orders_schema();
    let mut rng = Rng(0xDEAD_BEEF_CAFE_0002);
    let groups: Vec<RecordBatch> = (0..3)
        .map(|group| build_orders_batch(&schema, group, 50, &mut rng))
        .collect();
    let mut bytes = write_parquet_groups(schema, &groups);

    // Corrupt row group 2 (index 1) compressed data pages while keeping footer and RG1/RG3 intact.
    let reader = ParquetRecordBatchReaderBuilder::try_new(Bytes::copy_from_slice(&bytes))
        .expect("read pristine parquet");
    let col0 = reader.metadata().row_group(1).column(0);
    let offset = col0.data_page_offset() as usize;
    let compressed_len = col0.compressed_size() as usize;
    let end = (offset + compressed_len).min(bytes.len().saturating_sub(16));
    assert!(end > offset + 8, "row group 2 column chunk too small");
    for byte in &mut bytes[offset..end] {
        *byte ^= 0xFF;
    }

    // Self-verify repair recovers 2 of 3 row groups (100 of 150 rows).
    let repaired = repair_parquet(&bytes, "skip").expect("repair orders_damaged.parquet");
    assert_eq!(repaired.groups_total, 3);
    assert_eq!(repaired.groups_read, 2);
    assert_eq!(repaired.groups_failed, 1);
    assert_eq!(repaired.rows_recovered, 100);
    assert_eq!(repaired.rows_lost, 50);
    let salvaged = repaired.bytes.expect("salvaged parquet bytes");
    let check = inspect_parquet("repaired.parquet", &salvaged).expect("inspect salvaged");
    assert_eq!(check.row_count, 100);
    bytes
}

fn generate_schema_evolution_pair() -> (Vec<u8>, Vec<u8>) {
    let v1_schema = Arc::new(Schema::new(vec![
        Field::new("user_id", DataType::Int64, false),
        Field::new("email", DataType::Utf8, false),
        Field::new("plan", DataType::Utf8, false),
        Field::new("mrr_usd", DataType::Int64, true),
        Field::new("legacy_tier", DataType::Utf8, true),
    ]));
    let v1_batch = RecordBatch::try_new(
        v1_schema.clone(),
        vec![
            Arc::new(Int64Array::from(vec![101, 102, 103, 104, 105])),
            Arc::new(StringArray::from(vec![
                "alice@acme.io",
                "bob@northwind.dev",
                "carol@globex.co",
                "dan@initech.io",
                "eve@soylent.ai",
            ])),
            Arc::new(StringArray::from(vec!["pro", "team", "free", "enterprise", "pro"])),
            Arc::new(Int64Array::from(vec![Some(49), Some(199), Some(0), Some(999), None])),
            Arc::new(StringArray::from(vec![Some("gold"), Some("gold"), None, Some("platinum"), Some("silver")])),
        ],
    )
    .expect("v1 batch");
    let v1 = write_parquet_groups(v1_schema, &[v1_batch]);

    let v2_schema = Arc::new(Schema::new(vec![
        Field::new("user_id", DataType::Int64, false),
        Field::new("email", DataType::Utf8, false),
        Field::new("plan", DataType::Utf8, false),
        Field::new("mrr_usd", DataType::Float64, true),
        Field::new("country", DataType::Utf8, true),
    ]));
    let v2_batch = RecordBatch::try_new(
        v2_schema.clone(),
        vec![
            Arc::new(Int64Array::from(vec![101, 102, 103, 104, 105])),
            Arc::new(StringArray::from(vec![
                "alice@acme.io",
                "bob@northwind.dev",
                "carol@globex.co",
                "dan@initech.io",
                "eve@soylent.ai",
            ])),
            Arc::new(StringArray::from(vec!["pro", "team", "free", "enterprise", "pro"])),
            Arc::new(Float64Array::from(vec![Some(49.0), Some(199.5), Some(0.0), Some(999.0), None])),
            Arc::new(StringArray::from(vec![Some("US"), Some("DE"), Some("GB"), Some("US"), Some("IN")])),
        ],
    )
    .expect("v2 batch");
    let v2 = write_parquet_groups(v2_schema, &[v2_batch]);

    let diff = compare_parquet_schemas(&v1, &v2, "backward").expect("compare schemas");
    assert!(!diff.compatible);
    assert_eq!(diff.added.len(), 1);
    assert_eq!(diff.removed.len(), 1);
    assert_eq!(diff.retyped.len(), 1);
    (v1, v2)
}

fn generate_events_avro() -> Vec<u8> {
    let raw_schema = r#"{
      "type": "record",
      "name": "OrderEvent",
      "namespace": "com.dataengutils.events",
      "fields": [
        { "name": "event_id", "type": "long" },
        { "name": "event_type", "type": "string" },
        { "name": "order_id", "type": "long" },
        { "name": "region", "type": "string" },
        { "name": "amount_cents", "type": ["null", "long"], "default": null },
        { "name": "note", "type": ["null", "string"], "default": null }
      ]
    }"#;
    let schema = AvroSchema::parse_str(raw_schema).expect("parse avro schema");
    let mut writer = AvroWriter::new(&schema, Vec::new()).expect("avro writer");
    writer
        .add_user_metadata("source".to_string(), "kafka.orders.v2")
        .expect("add metadata");
    writer
        .add_user_metadata("schema.version".to_string(), "2")
        .expect("add metadata");

    let event_types = [
        "order.created",
        "payment.captured",
        "shipment.dispatched",
        "order.refunded",
    ];
    let regions = ["us-east", "eu-west", "us-west", "ap-south"];
    let notes = [
        None,
        Some("express shipping"),
        None,
        Some("promo applied"),
        Some("customer requested invoice"),
    ];

    for i in 0..25_i64 {
        let mut record = Record::new(&schema).expect("avro record");
        let event_type = event_types[(i as usize) % event_types.len()];
        let region = regions[(i as usize) % regions.len()];
        let amount: Option<i64> = if event_type == "shipment.dispatched" {
            None
        } else {
            Some(2_499 + (i * 1_375) % 45_000)
        };
        let note = notes[(i as usize) % notes.len()];

        record.put("event_id", 50_001 + i);
        record.put("event_type", event_type);
        record.put("order_id", 1001 + (i / 2));
        record.put("region", region);
        record.put("amount_cents", amount);
        record.put("note", note);
        writer.append_value(record).expect("append record");
    }

    let bytes = writer.into_inner().expect("finish avro");
    let inspected = inspect_avro("events.avro", &bytes).expect("inspect events.avro");
    assert_eq!(inspected.record_count, 25);
    assert_eq!(inspected.fields.len(), 6);
    assert_eq!(inspected.user_metadata.len(), 2);
    bytes
}

fn generate_csv_samples() -> (String, String) {
    let q1 = "\
order_id,order_date,region,amount_usd,status
1001,2025-01-04,us-east,149.50,completed
1002,2025-01-09,eu-west,89.00,completed
1003,2025-01-15,us-west,312.25,shipped
1004,2025-01-22,ap-south,45.99,completed
1005,2025-02-01,us-east,520.00,completed
1006,2025-02-07,eu-west,74.50,refunded
1007,2025-02-14,us-east,210.75,completed
1008,2025-02-23,us-west,128.00,shipped
1009,2025-03-03,ap-south,640.00,completed
1010,2025-03-11,us-east,59.99,pending
1011,2025-03-18,eu-west,415.00,completed
1012,2025-03-27,us-east,189.25,completed
";
    let q2 = "\
order_id,order_date,region,amount_usd,status,discount_code
1013,2025-04-02,us-east,275.00,completed,SPRING15
1014,2025-04-08,eu-west,92.50,shipped,
1015,2025-04-16,us-west,499.99,completed,VIP10
1016,2025-04-24,ap-south,64.00,completed,
1017,2025-05-03,us-east,330.40,completed,LAUNCH20
1018,2025-05-12,eu-west,155.00,pending,
1019,2025-05-20,us-west,780.00,completed,VIP10
1020,2025-05-29,us-east,42.50,refunded,
1021,2025-06-05,ap-south,215.00,completed,FREESHIP
1022,2025-06-14,eu-west,388.75,completed,
1023,2025-06-21,us-east,129.99,shipped,SPRING15
1024,2025-06-28,us-west,264.00,completed,
";
    (q1.to_string(), q2.to_string())
}

fn main() {
    let out_dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../public/samples");
    fs::create_dir_all(&out_dir).expect("create public/samples");

    let orders = generate_orders_parquet();
    let damaged = generate_damaged_parquet();
    let (v1, v2) = generate_schema_evolution_pair();
    let avro = generate_events_avro();
    let (q1, q2) = generate_csv_samples();

    let files: &[(&str, &[u8])] = &[
        ("orders.parquet", &orders),
        ("orders_damaged.parquet", &damaged),
        ("users_v1.parquet", &v1),
        ("users_v2.parquet", &v2),
        ("events.avro", &avro),
        ("sales_q1.csv", q1.as_bytes()),
        ("sales_q2.csv", q2.as_bytes()),
    ];

    let mut total = 0usize;
    for (name, data) in files {
        let path = out_dir.join(name);
        fs::write(&path, data).expect("write sample file");
        total += data.len();
        println!("wrote {} ({} bytes)", path.display(), data.len());
    }
    println!("total: {} bytes ({:.1} KB)", total, total as f64 / 1024.0);
}
