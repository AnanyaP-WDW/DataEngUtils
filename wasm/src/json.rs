use arrow_array::RecordBatch;
use arrow_schema::SchemaRef;
use arrow_select::concat::concat_batches;

use crate::parquet::{
    ensure_decode_budget, ensure_decode_budget_for_limit, fields_from_schema, reader_builder,
};
use crate::types::{err, ConversionOutput, EngineError, EngineResult};

const PREVIEW_ROWS: usize = 50;

/// `schema` → just the field list; `schema_preview` → schema + first 50 rows;
/// `rows` → every row. Output is pretty-printed JSON.
pub fn parquet_to_json(bytes: &[u8], mode: &str) -> EngineResult<ConversionOutput> {
    let builder = reader_builder(bytes)?;
    let schema = builder.schema().clone();
    let fields = fields_from_schema(&schema);
    let column_count = fields.len();

    match mode {
        "schema" => {
            let output = serde_json::to_vec_pretty(&fields).map_err(|error| err("json", error))?;
            Ok(ConversionOutput {
                bytes: output,
                row_count: 0,
                column_count,
            })
        }
        "schema_preview" => {
            ensure_decode_budget_for_limit(builder.metadata(), PREVIEW_ROWS)?;
            let total_rows = builder.metadata().file_metadata().num_rows().max(0) as usize;
            let reader = builder
                .with_limit(PREVIEW_ROWS)
                .with_batch_size(PREVIEW_ROWS)
                .build()
                .map_err(|error| err("parquet-read", error))?;
            let batches = reader
                .collect::<Result<Vec<_>, _>>()
                .map_err(|error| err("parquet-read", error))?;
            let merged = concat_or_empty(&schema, batches)?;
            let preview_value = json_value(&[merged])?;
            let value = serde_json::json!({ "schema": fields, "preview": preview_value });
            let output = serde_json::to_vec_pretty(&value).map_err(|error| err("json", error))?;
            Ok(ConversionOutput {
                bytes: output,
                row_count: total_rows,
                column_count,
            })
        }
        "rows" => {
            let batches = read_all(builder)?;
            let row_count = batches.iter().map(RecordBatch::num_rows).sum::<usize>();
            let merged = concat_or_empty(&schema, batches)?;
            let output = json_bytes(&[merged])?;
            Ok(ConversionOutput {
                bytes: output,
                row_count,
                column_count,
            })
        }
        other => Err(EngineError::new(
            "json-mode",
            format!("Unsupported JSON mode: {other}"),
        )),
    }
}

type Builder = parquet::arrow::arrow_reader::ParquetRecordBatchReaderBuilder<bytes::Bytes>;

fn read_all(builder: Builder) -> EngineResult<Vec<RecordBatch>> {
    ensure_decode_budget(builder.metadata())?;
    let reader = builder.build().map_err(|error| err("parquet-read", error))?;
    reader
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| err("parquet-read", error))
}

fn concat_or_empty(schema: &SchemaRef, batches: Vec<RecordBatch>) -> EngineResult<RecordBatch> {
    if batches.is_empty() {
        let columns = schema
            .fields()
            .iter()
            .map(|field| arrow_array::new_null_array(field.data_type(), 0))
            .collect();
        return RecordBatch::try_new(schema.clone(), columns).map_err(|error| err("json-empty", error));
    }
    concat_batches(schema, &batches).map_err(|error| err("json-concat", error))
}

fn json_value(batches: &[RecordBatch]) -> EngineResult<serde_json::Value> {
    let mut buffer = Vec::new();
    {
        let mut writer = arrow_json::ArrayWriter::new(&mut buffer);
        let refs: Vec<&RecordBatch> = batches.iter().collect();
        writer
            .write_batches(&refs)
            .map_err(|error| err("json-write", error))?;
        writer.finish().map_err(|error| err("json-write", error))?;
    }
    serde_json::from_slice(&buffer).map_err(|error| err("json", error))
}

pub(crate) fn json_bytes(batches: &[RecordBatch]) -> EngineResult<Vec<u8>> {
    let value = json_value(batches)?;
    serde_json::to_vec_pretty(&value).map_err(|error| err("json", error))
}
