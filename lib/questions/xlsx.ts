import { strToU8, zipSync } from "fflate";

const esc = (s: string) =>
  s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function colName(i: number): string {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

export type Sheet = {
  name: string;
  rows: (string | number)[][];
  /** Column widths in characters. Setting them also formats the columns as Text, so Excel doesn't turn "1/2" into a date. */
  widths?: number[];
  /** Column names to colour in the first row. */
  highlight?: string[];
  /** Choices offered in a column, by its name. Other values can still be typed. */
  choices?: Record<string, readonly string[]>;
};

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG = "http://schemas.openxmlformats.org/package/2006";
const TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml";
/** Cell styles, in the order of <cellXfs> below. */
const STYLE = { text: 1, head: 2, headHighlight: 3 };
const LAST_CHOICE_ROW = 1001;

function sheetXml({ rows, widths, highlight = [], choices = {} }: Sheet): string {
  const head = (rows[0] ?? []).map(String);
  const style = (ri: number, ci: number) => (ri === 0 ? (highlight.includes(head[ci]) ? STYLE.headHighlight : STYLE.head) : widths ? STYLE.text : 0);
  const data = rows
    .map((r, ri) => {
      const cells = r
        .map((v, ci) => {
          const s = String(v ?? "");
          if (!s) return "";
          return `<c r="${colName(ci)}${ri + 1}" t="inlineStr" s="${style(ri, ci)}"><is><t xml:space="preserve">${esc(s)}</t></is></c>`;
        })
        .join("");
      return `<row r="${ri + 1}">${cells}</row>`;
    })
    .join("");
  const cols = widths?.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" style="${STYLE.text}" customWidth="1"/>`).join("")}</cols>` : "";
  // Excel allows at most 255 characters of choices and separates them with commas.
  const lists = Object.entries(choices)
    .map(([name, values]) => ({ col: head.indexOf(name), text: values.join(",") }))
    .filter((l) => l.col >= 0 && l.text && l.text.length <= 255 && !choices[head[l.col]].some((v) => v.includes(",")))
    .map((l) => `<dataValidation type="list" allowBlank="1" showErrorMessage="0" sqref="${colName(l.col)}2:${colName(l.col)}${LAST_CHOICE_ROW}"><formula1>"${esc(l.text)}"</formula1></dataValidation>`);
  const validations = lists.length ? `<dataValidations count="${lists.length}">${lists.join("")}</dataValidations>` : "";
  return `${XML}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols}<sheetData>${data}</sheetData>${validations}</worksheet>`;
}

/**
 * A minimal .xlsx: every cell is an inline string (numbers too, so "0.25" round-trips exactly), the first row bold and
 * frozen. Enough for Excel, Google Sheets and LibreOffice, without pulling in a spreadsheet library.
 */
export function toWorkbook(sheets: Sheet[]): Uint8Array {
  const each = (f: (s: Sheet, n: number) => string) => sheets.map((s, i) => f(s, i + 1)).join("");
  const files: Record<string, string> = {
    "[Content_Types].xml": `${XML}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/>${each((_, n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="${TYPE}.worksheet+xml"/>`)}<Override PartName="/xl/styles.xml" ContentType="${TYPE}.styles+xml"/></Types>`,
    "_rels/.rels": `${XML}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${each((s, n) => `<sheet name="${esc(s.name)}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${XML}<Relationships xmlns="${PKG}/relationships">${each((_, n) => `<Relationship Id="rId${n}" Type="${REL}/worksheet" Target="worksheets/sheet${n}.xml"/>`)}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    // Styles 0 plain, 1 text (number format 49), 2 bold, 3 bold on gold.
    "xl/styles.xml": `${XML}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFDE9A9"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs></styleSheet>`,
  };
  sheets.forEach((s, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = sheetXml(s); });
  return zipSync(Object.fromEntries(Object.entries(files).map(([name, xml]) => [name, strToU8(xml)])), { level: 6 });
}

export const toXlsx = (rows: (string | number)[][], name = "Questions"): Uint8Array => toWorkbook([{ name, rows }]);
