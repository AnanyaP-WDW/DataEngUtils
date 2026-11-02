use arrow_array::cast::AsArray;
use arrow_array::types::{
    Float32Type, Float64Type, Int16Type, Int32Type, Int64Type, Int8Type, UInt16Type, UInt32Type,
    UInt64Type, UInt8Type,
};
use arrow_array::Array;
use arrow_schema::{DataType, TimeUnit};
use parquet::basic::{Compression, LogicalType};
use parquet::file::statistics::Statistics;

/// Map an arrow type to the display label the Polars-based UI used, so schema
/// output is unchanged after the engine swap.
pub fn dtype_label(dtype: &DataType) -> String {
    use DataType::*;
    match dtype {
        Null => "null".to_string(),
        Boolean => "bool".to_string(),
        Int8 => "i8".to_string(),
        Int16 => "i16".to_string(),
        Int32 => "i32".to_string(),
        Int64 => "i64".to_string(),
        UInt8 => "u8".to_string(),
        UInt16 => "u16".to_string(),
        UInt32 => "u32".to_string(),
        UInt64 => "u64".to_string(),
        Float16 => "f16".to_string(),
        Float32 => "f32".to_string(),
        Float64 => "f64".to_string(),
        Utf8 | LargeUtf8 | Utf8View => "str".to_string(),
        Binary | LargeBinary | BinaryView => "binary".to_string(),
        Date32 | Date64 => "date".to_string(),
        Time32(_) | Time64(_) => "time".to_string(),
        Timestamp(unit, None) => format!("datetime[{}]", unit_label(unit)),
        Timestamp(unit, Some(tz)) => format!("datetime[{}, {tz}]", unit_label(unit)),
        Duration(unit) => format!("duration[{}]", unit_label(unit)),
        List(field) | LargeList(field) | ListView(field) => {
            format!("list[{}]", dtype_label(field.data_type()))
        }
        Struct(fields) => {
            let inner = fields
                .iter()
                .map(|f| format!("{}: {}", f.name(), dtype_label(f.data_type())))
                .collect::<Vec<_>>()
                .join(", ");
            format!("struct[{inner}]")
        }
        other => format!("{other:?}").to_lowercase(),
    }
}

fn unit_label(unit: &TimeUnit) -> &'static str {
    match unit {
        TimeUnit::Second => "s",
        TimeUnit::Millisecond => "ms",
        TimeUnit::Microsecond => "μs",
        TimeUnit::Nanosecond => "ns",
    }
}

pub fn compression_label(compression: Compression) -> String {
    match compression {
        Compression::UNCOMPRESSED => "Uncompressed",
        Compression::SNAPPY => "Snappy",
        Compression::GZIP(_) => "Gzip",
        Compression::LZO => "Lzo",
        Compression::BROTLI(_) => "Brotli",
        Compression::LZ4 => "Lz4",
        Compression::ZSTD(_) => "Zstd",
        Compression::LZ4_RAW => "Lz4Raw",
    }
    .to_string()
}

pub fn parse_compression(value: &str) -> Compression {
    match value.to_lowercase().as_str() {
        "gzip" => Compression::GZIP(Default::default()),
        "zstd" => Compression::ZSTD(Default::default()),
        "brotli" => Compression::BROTLI(Default::default()),
        "lz4" => Compression::LZ4_RAW,
        "none" | "uncompressed" => Compression::UNCOMPRESSED,
        _ => Compression::SNAPPY,
    }
}

/// Render one cell the way Polars' `AnyValue` Display did: strings are quoted,
/// nulls print as `null`, lists as `[a, b]`.
pub fn format_cell(array: &dyn Array, row: usize) -> String {
    if array.is_null(row) {
        return "null".to_string();
    }
    match array.data_type() {
        DataType::Boolean => array.as_boolean().value(row).to_string(),
        DataType::Int8 => array.as_primitive::<Int8Type>().value(row).to_string(),
        DataType::Int16 => array.as_primitive::<Int16Type>().value(row).to_string(),
        DataType::Int32 => array.as_primitive::<Int32Type>().value(row).to_string(),
        DataType::Int64 => array.as_primitive::<Int64Type>().value(row).to_string(),
        DataType::UInt8 => array.as_primitive::<UInt8Type>().value(row).to_string(),
        DataType::UInt16 => array.as_primitive::<UInt16Type>().value(row).to_string(),
        DataType::UInt32 => array.as_primitive::<UInt32Type>().value(row).to_string(),
        DataType::UInt64 => array.as_primitive::<UInt64Type>().value(row).to_string(),
        DataType::Float32 => {
            format!("{}", array.as_primitive::<Float32Type>().value(row))
        }
        DataType::Float64 => {
            format!("{}", array.as_primitive::<Float64Type>().value(row))
        }
        DataType::Utf8 => quote(array.as_string::<i32>().value(row)),
        DataType::LargeUtf8 => quote(array.as_string::<i64>().value(row)),
        DataType::Utf8View => quote(array.as_string_view().value(row)),
        DataType::Date32 => date32_label(array.as_primitive::<Int32Type>().value(row)),
        DataType::List(_) => format_list(array.as_list::<i32>().value(row)),
        DataType::LargeList(_) => format_list(array.as_list::<i64>().value(row)),
        other => format!("<unsupported {other:?}>"),
    }
}

fn quote(value: &str) -> String {
    format!("\"{value}\"")
}

fn format_list(values: arrow_array::ArrayRef) -> String {
    let rendered = (0..values.len())
        .map(|index| format_cell(values.as_ref(), index))
        .collect::<Vec<_>>()
        .join(", ");
    format!("[{rendered}]")
}

/// Days-since-epoch to `YYYY-MM-DD` (Howard Hinnant's civil algorithm).
pub(crate) fn date32_label(days: i32) -> String {
    let z = days as i64 + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let year = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = if month <= 2 { year + 1 } else { year };
    format!("{year:04}-{month:02}-{day:02}")
}

/// Raw byte stats: UTF-8 text when possible, else the first 32 bytes as hex.
pub fn format_bytes(bytes: &[u8]) -> String {
    match std::str::from_utf8(bytes) {
        Ok(text) => text.to_string(),
        Err(_) => bytes
            .iter()
            .take(32)
            .map(|byte| format!("{byte:02x}"))
            .collect::<Vec<_>>()
            .join(""),
    }
}

pub fn stats_min_max(
    stats: &Statistics,
    logical: Option<&LogicalType>,
) -> (Option<String>, Option<String>) {
    match stats {
        Statistics::Boolean(s) => num(s.min_opt(), s.max_opt(), |v| v.to_string()),
        Statistics::Int32(s) => match logical {
            Some(LogicalType::Integer(int)) if !int.is_signed && int.bit_width == 32 => {
                num(s.min_opt(), s.max_opt(), |v| (*v as u32).to_string())
            }
            _ => num(s.min_opt(), s.max_opt(), |v| v.to_string()),
        },
        Statistics::Int64(s) => match logical {
            Some(LogicalType::Integer(int)) if !int.is_signed && int.bit_width == 64 => {
                num(s.min_opt(), s.max_opt(), |v| (*v as u64).to_string())
            }
            _ => num(s.min_opt(), s.max_opt(), |v| v.to_string()),
        },
        Statistics::Int96(s) => num(s.min_opt(), s.max_opt(), |v| format!("{v:?}")),
        Statistics::Float(s) => num(s.min_opt(), s.max_opt(), |v| v.to_string()),
        Statistics::Double(s) => num(s.min_opt(), s.max_opt(), |v| v.to_string()),
        Statistics::ByteArray(s) => num(s.min_opt(), s.max_opt(), |v| format_bytes(v.data())),
        Statistics::FixedLenByteArray(s) => {
            num(s.min_opt(), s.max_opt(), |v| format_bytes(v.data()))
        }
    }
}

fn num<T>(min: Option<&T>, max: Option<&T>, render: impl Fn(&T) -> String) -> (Option<String>, Option<String>) {
    (min.map(&render), max.map(render))
}

pub fn stats_null_count(stats: &Statistics) -> Option<u64> {
    match stats {
        Statistics::Boolean(s) => s.null_count_opt(),
        Statistics::Int32(s) => s.null_count_opt(),
        Statistics::Int64(s) => s.null_count_opt(),
        Statistics::Int96(s) => s.null_count_opt(),
        Statistics::Float(s) => s.null_count_opt(),
        Statistics::Double(s) => s.null_count_opt(),
        Statistics::ByteArray(s) => s.null_count_opt(),
        Statistics::FixedLenByteArray(s) => s.null_count_opt(),
    }
}
