"""洛曦本地桥接的文档生成脚本：由 server.py 通过 subprocess 调用。

用法：python3 docgen.py '<json>'
JSON 字段：
  type: "docx" | "xlsx"
  filename: 目标文件名（仅 basename，扩展名须与 type 匹配）
  title: docx 标题（可选）
  paragraphs: docx 段落列表（可选）
  tables: docx 表格列表，每项是二维数组（可选）
  sheets: xlsx 工作表列表，每项 {name, rows}
"""
import json
import os
import sys
from pathlib import Path

SHARED_ROOT = Path(os.environ.get("LUX_SHARED_DIR", "/mnt/data/lux-share")).resolve()
MAX_ROWS = 5000


def fail(message):
    print(json.dumps({"error": message}, ensure_ascii=False))
    sys.exit(1)


def main():
    if len(sys.argv) != 2:
        fail("参数数量不正确")
    try:
        payload = json.loads(sys.argv[1])
    except ValueError:
        fail("参数不是合法 JSON")
    if not isinstance(payload, dict):
        fail("参数格式无效")

    kind = payload.get("type")
    filename = payload.get("filename")
    if kind not in {"docx", "xlsx"}:
        fail("只支持 docx 或 xlsx")
    if not isinstance(filename, str) or not filename:
        fail("缺少文件名")
    name = Path(filename).name
    if name != filename or "/" in filename or "\\" in filename:
        fail("文件名不能包含路径")
    if name.startswith("."):
        fail("文件名不能以点开头")
    if kind == "docx" and Path(name).suffix.lower() != ".docx":
        fail("文件名应以 .docx 结尾")
    if kind == "xlsx" and Path(name).suffix.lower() != ".xlsx":
        fail("文件名应以 .xlsx 结尾")

    target = (SHARED_ROOT / name).resolve()
    if not target.is_relative_to(SHARED_ROOT):
        fail("目标路径超出共享目录")
    if not target.parent.is_dir():
        fail("目标目录不存在")
    if target.exists() and not target.is_file():
        fail("目标路径不是普通文件")

    try:
        if kind == "docx":
            from docx import Document
            document = Document()
            title = payload.get("title")
            if isinstance(title, str) and title.strip():
                document.add_heading(title.strip()[:200], level=1)
            paragraphs = payload.get("paragraphs") or []
            if not isinstance(paragraphs, list):
                fail("paragraphs 必须是数组")
            for paragraph in paragraphs[:MAX_ROWS]:
                document.add_paragraph(str(paragraph))
            tables = payload.get("tables") or []
            if not isinstance(tables, list):
                fail("tables 必须是数组")
            for table in tables[:20]:
                if not isinstance(table, list) or not table:
                    continue
                width = max(len(row) for row in table if isinstance(row, list))
                if width == 0:
                    continue
                grid = document.add_table(rows=len(table), cols=width)
                for row_index, row in enumerate(table):
                    if not isinstance(row, list):
                        continue
                    for col_index, value in enumerate(row):
                        grid.cell(row_index, col_index).text = str(value)
                document.add_paragraph("")
            document.save(target)
        else:
            from openpyxl import Workbook
            workbook = Workbook()
            sheets = payload.get("sheets") or []
            if not isinstance(sheets, list) or not sheets:
                fail("sheets 不能为空")
            for index, sheet in enumerate(sheets[:20]):
                if not isinstance(sheet, dict):
                    continue
                worksheet = workbook.active if index == 0 else workbook.create_sheet()
                sheet_name = sheet.get("name")
                if isinstance(sheet_name, str) and sheet_name.strip():
                    worksheet.title = sheet_name.strip()[:31]
                rows = sheet.get("rows") or []
                if not isinstance(rows, list):
                    continue
                for row in rows[:MAX_ROWS]:
                    values = row if isinstance(row, list) else [row]
                    worksheet.append([str(value) if value is not None else "" for value in values])
            workbook.save(target)
    except ImportError as error:
        fail(f"服务器缺少生成库：{error}")
    except Exception as error:  # noqa: BLE001
        fail(f"生成文档失败：{error}")

    print(json.dumps({"path": name, "size": target.stat().st_size}, ensure_ascii=False))


if __name__ == "__main__":
    main()
