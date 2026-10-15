use std::collections::BTreeMap;
use std::io::Cursor;

use apache_avro::{types::Value as AvroValue, Reader, Schema as AvroSchema};

use crate::types::{err, AvroInspectResult, EngineResult, FieldInfo, KeyValueInfo, PreviewTable};

const PREVIEW_ROWS: usize = 50;

pub fn inspect_avro(name: &str, bytes: &[u8]) -> EngineResult<AvroInspectResult> {
    let reader = Reader::new(Cursor::new(bytes)).map_err(|error| err("avro-open", error))?;
    let schema = reader.writer_schema().clone();
    let schema_json = serde_json::to_string_pretty(&schema).map_err(|error| err("avro-schema", error))?;
    let fields = avro_field_info(&schema);
    let columns: Vec<String> = fields.iter().map(|field| field.name.clone()).collect();

    let mut user_metadata: Vec<KeyValueInfo> = reader
        .user_metadata()
        .iter()
        .map(|(key, value)| KeyValueInfo {
            key: key.clone(),
            value: Some(String::from_utf8_lossy(value).to_string()),
        })
        .collect();
    user_metadata.sort_by(|a, b| a.key.cmp(&b.key));

    let mut record_count = 0usize;
    let mut rows = Vec::new();
    for value in reader {
        let value = value.map_err(|error| err("avro-read", error))?;
        if rows.len() < PREVIEW_ROWS {
            rows.push(avro_value_to_row(value, &columns));
        }
        record_count += 1;
    }

    Ok(AvroInspectResult {
        path: name.to_string(),
        file_size_bytes: bytes.len() as u64,
        record_count,
        schema_json,
        fields,
        user_metadata,
        preview: PreviewTable { columns, rows },
    })
}

fn avro_schema_label(schema: &AvroSchema) -> String {
    match schema {
        AvroSchema::Null => "null".to_string(),
        AvroSchema::Boolean => "boolean".to_string(),
        AvroSchema::Int => "int".to_string(),
        AvroSchema::Long => "long".to_string(),
        AvroSchema::Float => "float".to_string(),
        AvroSchema::Double => "double".to_string(),
        AvroSchema::Bytes => "bytes".to_string(),
        AvroSchema::String => "string".to_string(),
        AvroSchema::Array(_) => "array".to_string(),
        AvroSchema::Map(_) => "map".to_string(),
        AvroSchema::Union(union) => union
            .variants()
            .iter()
            .map(avro_schema_label)
            .collect::<Vec<_>>()
            .join(" | "),
        AvroSchema::Record(record) => format!("record {}", record.name.fullname(None)),
        AvroSchema::Enum(record) => format!("enum {}", record.name.fullname(None)),
        AvroSchema::Fixed(record) => format!("fixed {}", record.name.fullname(None)),
        AvroSchema::Decimal(_) => "decimal".to_string(),
        AvroSchema::BigDecimal => "bigdecimal".to_string(),
        AvroSchema::Uuid(_) => "uuid".to_string(),
        AvroSchema::Date => "date".to_string(),
        AvroSchema::TimeMillis => "time-millis".to_string(),
        AvroSchema::TimeMicros => "time-micros".to_string(),
        AvroSchema::TimestampMillis => "timestamp-millis".to_string(),
        AvroSchema::TimestampMicros => "timestamp-micros".to_string(),
        AvroSchema::TimestampNanos => "timestamp-nanos".to_string(),
        AvroSchema::LocalTimestampMillis => "local-timestamp-millis".to_string(),
        AvroSchema::LocalTimestampMicros => "local-timestamp-micros".to_string(),
        AvroSchema::LocalTimestampNanos => "local-timestamp-nanos".to_string(),
        AvroSchema::Duration(_) => "duration".to_string(),
        AvroSchema::Ref { name } => format!("ref {}", name.fullname(None)),
    }
}

fn avro_field_info(schema: &AvroSchema) -> Vec<FieldInfo> {
    match schema {
        AvroSchema::Record(record) => record
            .fields
            .iter()
            .map(|field| FieldInfo {
                name: field.name.clone(),
                dtype: avro_schema_label(&field.schema),
                nullable: field.is_nullable(),
            })
            .collect(),
        other => vec![FieldInfo {
            name: "value".to_string(),
            dtype: avro_schema_label(other),
            nullable: matches!(other, AvroSchema::Null),
        }],
    }
}

fn avro_value_to_row(value: AvroValue, columns: &[String]) -> Vec<String> {
    match value {
        AvroValue::Record(fields) => {
            let values: BTreeMap<String, AvroValue> = fields.into_iter().collect();
            columns
                .iter()
                .map(|column| {
                    values
                        .get(column)
                        .cloned()
                        .and_then(|value| serde_json::Value::try_from(value).ok())
                        .map(|value| value.to_string())
                        .unwrap_or_default()
                })
                .collect()
        }
        other => vec![serde_json::Value::try_from(other)
            .map(|value| value.to_string())
            .unwrap_or_else(|_| "<unrepresentable>".to_string())],
    }
}
