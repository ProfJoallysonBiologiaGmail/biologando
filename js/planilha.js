// Lê planilhas .xlsx e .csv no próprio navegador, sem biblioteca. Nada é enviado para fora.
// Devolve [{ nome, linhas: [[célula, …], …] }], com cada célula como texto.

export async function lerPlanilha(arquivo) {
  if (arquivo.size > 15e6) throw new Error('A planilha é grande demais (máximo de 15 MB).');
  const buf = await arquivo.arrayBuffer(), b = new Uint8Array(buf);
  if (b[0] === 0x50 && b[1] === 0x4b) return lerXlsx(buf);
  if (b[0] === 0xd0 && b[1] === 0xcf) throw new Error('Este é o formato antigo do Excel (.xls). No Excel, use "Salvar como" e escolha .xlsx.');
  return [{ nome: arquivo.name.replace(/\.[^.]+$/, ''), linhas: lerCSV(decodificar(b)) }];
}

// O Excel em português costuma salvar .csv fora do UTF-8
function decodificar(b) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); }
  catch { return new TextDecoder('windows-1252').decode(b); }
}

export function lerCSV(texto) {
  const t = texto.replace(/^\ufeff/, '');
  const primeira = t.split(/\r?\n/).find(l => l.trim()) || '';
  const conta = (s) => primeira.split(s).length;
  const sep = [';', '\t', ','].reduce((m, s) => conta(s) > conta(m) ? s : m, ';');
  const linhas = []; let linha = [], cel = '', aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) { if (c !== '"') cel += c; else if (t[i + 1] === '"') { cel += '"'; i++; } else aspas = false; }
    else if (c === '"' && !cel) aspas = true;
    else if (c === sep) { linha.push(cel.trim()); cel = ''; }
    else if (c === '\n') { linha.push(cel.trim()); linhas.push(linha); linha = []; cel = ''; }
    else if (c !== '\r') cel += c;
  }
  if (cel || linha.length) { linha.push(cel.trim()); linhas.push(linha); }
  return linhas;
}

async function lerXlsx(buf) {
  if (!('DecompressionStream' in window)) throw new Error('Atualize o navegador para ler .xlsx, ou salve a planilha como .csv.');
  const arquivos = lerZip(buf);
  const xml = async (nome) => {
    const f = arquivos.get(nome); if (!f) return null;
    return new DOMParser().parseFromString(new TextDecoder().decode(await f()), 'application/xml');
  };
  const tags = (el, n) => [...el.getElementsByTagNameNS('*', n)];
  const livro = await xml('xl/workbook.xml');
  if (!livro) throw new Error('Não consegui ler esta planilha. Salve como .xlsx ou .csv e tente de novo.');
  const rels = Object.fromEntries(tags(await xml('xl/_rels/workbook.xml.rels'), 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
  // o texto fonético (rPh) não faz parte da célula
  const textoDe = (el) => tags(el, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
  const sst = await xml('xl/sharedStrings.xml');
  const textos = sst ? tags(sst, 'si').map(textoDe) : [];
  const abas = [];
  for (const s of tags(livro, 'sheet')) {
    if (s.getAttribute('state') && s.getAttribute('state') !== 'visible') continue;
    const id = [...s.attributes].find(a => a.localName === 'id' && a.name !== 'sheetId')?.value;
    const alvo = rels[id]; if (!alvo) continue;
    const doc = await xml(alvo.startsWith('/') ? alvo.slice(1) : 'xl/' + alvo.replace(/^\.\//, ''));
    if (!doc) continue;
    const linhas = [];
    for (const row of tags(doc, 'row')) {
      const linha = [];
      for (const c of tags(row, 'c')) {
        const letras = (c.getAttribute('r') || '').match(/^[A-Z]+/)?.[0];
        const col = letras ? [...letras].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : linha.length;
        const tipo = c.getAttribute('t'), v = tags(c, 'v')[0]?.textContent ?? '';
        linha[col] = (tipo === 's' ? textos[+v] ?? '' : tipo === 'inlineStr' ? textoDe(c) : tipo === 'e' ? '' : v).trim();
      }
      linhas.push(Array.from(linha, x => x ?? ''));
    }
    abas.push({ nome: s.getAttribute('name') || `Aba ${abas.length + 1}`, linhas });
  }
  return abas;
}

// Índice de um .zip: nome -> função que devolve os bytes
function lerZip(buf) {
  const d = new DataView(buf), nomes = new Map();
  let fim = buf.byteLength - 22;
  while (fim >= 0 && d.getUint32(fim, true) !== 0x06054b50) fim--;
  if (fim < 0) throw new Error('O arquivo está incompleto ou não é uma planilha.');
  let p = d.getUint32(fim + 16, true);
  for (let n = d.getUint16(fim + 10, true); n > 0; n--) {
    const metodo = d.getUint16(p + 10, true), tam = d.getUint32(p + 20, true), ln = d.getUint16(p + 28, true), local = d.getUint32(p + 42, true);
    const nome = new TextDecoder().decode(new Uint8Array(buf, p + 46, ln));
    nomes.set(nome, async () => {
      const ini = local + 30 + d.getUint16(local + 26, true) + d.getUint16(local + 28, true);
      const dados = new Uint8Array(buf, ini, tam);
      if (metodo === 0) return dados;
      return new Uint8Array(await new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    });
    p += 46 + ln + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
  }
  return nomes;
}
