import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const INDEX_PATH = path.join(ROOT, 'index.html');
const CSS_PATH = path.join(ROOT, 'policybuilder.css');
const JS_PATH = path.join(ROOT, 'policybuilder.js');

const args = process.argv.slice(2);
const outArgIndex = args.indexOf('--out');
const outPath = outArgIndex >= 0 && args[outArgIndex + 1]
  ? path.resolve(ROOT, args[outArgIndex + 1])
  : path.join(ROOT, 'dist', 'policybuilder.offline.min.html');

const REGEX_KEYWORDS = new Set([
  'return',
  'throw',
  'case',
  'delete',
  'void',
  'typeof',
  'instanceof',
  'new',
  'in',
  'of',
  'yield',
  'await'
]);

function isWordChar(ch) {
  return /[A-Za-z0-9_$]/.test(ch);
}

function getPreviousToken(text) {
  let i = text.length - 1;
  while (i >= 0 && /\s/.test(text[i])) i -= 1;
  if (i < 0) return { type: 'none', value: '' };

  const ch = text[i];
  if (isWordChar(ch)) {
    let j = i;
    while (j >= 0 && isWordChar(text[j])) j -= 1;
    return { type: 'word', value: text.slice(j + 1, i + 1) };
  }

  if (/\d/.test(ch)) {
    let j = i;
    while (j >= 0 && /[\d._xobA-Fa-f]/.test(text[j])) j -= 1;
    return { type: 'number', value: text.slice(j + 1, i + 1) };
  }

  return { type: 'punct', value: ch };
}

function canStartRegex(text) {
  const prev = getPreviousToken(text);
  if (prev.type === 'none') return true;

  if (prev.type === 'word') {
    return REGEX_KEYWORDS.has(prev.value);
  }

  return '({[=,:;!&|?+-*~%^<>'.includes(prev.value);
}

function stripCssComments(css) {
  let out = '';
  let i = 0;
  let inSingle = false;
  let inDouble = false;

  while (i < css.length) {
    const ch = css[i];
    const next = css[i + 1];

    if (inSingle) {
      out += ch;
      if (ch === '\\') {
        if (i + 1 < css.length) {
          out += css[i + 1];
          i += 2;
          continue;
        }
      } else if (ch === "'") {
        inSingle = false;
      }
      i += 1;
      continue;
    }

    if (inDouble) {
      out += ch;
      if (ch === '\\') {
        if (i + 1 < css.length) {
          out += css[i + 1];
          i += 2;
          continue;
        }
      } else if (ch === '"') {
        inDouble = false;
      }
      i += 1;
      continue;
    }

    if (ch === "'") {
      inSingle = true;
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '"') {
      inDouble = true;
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '/' && next === '*') {
      i += 2;
      while (i < css.length && !(css[i] === '*' && css[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

function minifyCss(css) {
  let out = stripCssComments(css);
  out = out.replace(/\s+/g, ' ');
  out = out.replace(/\s*([{}:;,>])\s*/g, '$1');
  out = out.replace(/;}/g, '}');
  return out.trim();
}

function stripJsComments(js) {
  let out = '';
  let i = 0;
  let mode = 'normal';
  let escaped = false;
  let regexInClass = false;
  let templateExprDepth = 0;

  while (i < js.length) {
    const ch = js[i];
    const next = js[i + 1];

    if (mode === 'line-comment') {
      if (ch === '\n') {
        out += '\n';
        mode = 'normal';
      }
      i += 1;
      continue;
    }

    if (mode === 'block-comment') {
      if (ch === '*' && next === '/') {
        i += 2;
        mode = 'normal';
      } else {
        i += 1;
      }
      continue;
    }

    if (mode === 'single-quote') {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === "'") mode = 'normal';
      i += 1;
      continue;
    }

    if (mode === 'double-quote') {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') mode = 'normal';
      i += 1;
      continue;
    }

    if (mode === 'template') {
      out += ch;
      if (escaped) {
        escaped = false;
        i += 1;
        continue;
      }

      if (ch === '\\') {
        escaped = true;
        i += 1;
        continue;
      }

      if (ch === '`') {
        mode = 'normal';
        i += 1;
        continue;
      }

      if (ch === '$' && next === '{') {
        out += '{';
        templateExprDepth = 1;
        mode = 'normal';
        i += 2;
        continue;
      }

      i += 1;
      continue;
    }

    if (mode === 'regex') {
      out += ch;

      if (escaped) {
        escaped = false;
        i += 1;
        continue;
      }

      if (ch === '\\') {
        escaped = true;
        i += 1;
        continue;
      }

      if (ch === '[') {
        regexInClass = true;
        i += 1;
        continue;
      }

      if (ch === ']' && regexInClass) {
        regexInClass = false;
        i += 1;
        continue;
      }

      if (ch === '/' && !regexInClass) {
        i += 1;
        while (i < js.length && /[a-z]/i.test(js[i])) {
          out += js[i];
          i += 1;
        }
        mode = 'normal';
        continue;
      }

      i += 1;
      continue;
    }

    if (templateExprDepth > 0) {
      if (ch === '{') templateExprDepth += 1;
      if (ch === '}') {
        templateExprDepth -= 1;
        out += ch;
        i += 1;
        if (templateExprDepth === 0) mode = 'template';
        continue;
      }
    }

    if (ch === "'") {
      mode = 'single-quote';
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '"') {
      mode = 'double-quote';
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '`') {
      mode = 'template';
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '/' && next === '/') {
      mode = 'line-comment';
      i += 2;
      continue;
    }

    if (ch === '/' && next === '*') {
      mode = 'block-comment';
      i += 2;
      continue;
    }

    if (ch === '/' && canStartRegex(out)) {
      mode = 'regex';
      regexInClass = false;
      escaped = false;
      out += ch;
      i += 1;
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

function shouldKeepSpace(prev, next) {
  if (!prev || !next) return false;

  if (isWordChar(prev) && isWordChar(next)) return true;
  if ((prev === '+' && next === '+') || (prev === '-' && next === '-')) return true;
  if (prev === '/' && (next === '/' || next === '*')) return true;

  return false;
}

function collapseJsWhitespace(js) {
  let out = '';
  let i = 0;
  let mode = 'normal';
  let escaped = false;
  let regexInClass = false;
  let templateExprDepth = 0;
  let pendingSpace = false;

  while (i < js.length) {
    const ch = js[i];
    const next = js[i + 1];

    if (mode === 'single-quote') {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === "'") mode = 'normal';
      i += 1;
      continue;
    }

    if (mode === 'double-quote') {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') mode = 'normal';
      i += 1;
      continue;
    }

    if (mode === 'template') {
      out += ch;
      if (escaped) {
        escaped = false;
        i += 1;
        continue;
      }

      if (ch === '\\') {
        escaped = true;
        i += 1;
        continue;
      }

      if (ch === '`') {
        mode = 'normal';
        i += 1;
        continue;
      }

      if (ch === '$' && next === '{') {
        out += '{';
        templateExprDepth = 1;
        mode = 'normal';
        i += 2;
        continue;
      }

      i += 1;
      continue;
    }

    if (mode === 'regex') {
      out += ch;

      if (escaped) {
        escaped = false;
        i += 1;
        continue;
      }

      if (ch === '\\') {
        escaped = true;
        i += 1;
        continue;
      }

      if (ch === '[') {
        regexInClass = true;
        i += 1;
        continue;
      }

      if (ch === ']' && regexInClass) {
        regexInClass = false;
        i += 1;
        continue;
      }

      if (ch === '/' && !regexInClass) {
        i += 1;
        while (i < js.length && /[a-z]/i.test(js[i])) {
          out += js[i];
          i += 1;
        }
        mode = 'normal';
        continue;
      }

      i += 1;
      continue;
    }

    if (templateExprDepth > 0) {
      if (ch === '{') templateExprDepth += 1;
      if (ch === '}') {
        templateExprDepth -= 1;
        out += ch;
        i += 1;
        if (templateExprDepth === 0) mode = 'template';
        continue;
      }
    }

    if (/\s/.test(ch)) {
      pendingSpace = true;
      i += 1;
      continue;
    }

    if (pendingSpace) {
      const prev = out[out.length - 1] || '';
      if (shouldKeepSpace(prev, ch)) out += ' ';
      pendingSpace = false;
    }

    if (ch === "'") {
      mode = 'single-quote';
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '"') {
      mode = 'double-quote';
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '`') {
      mode = 'template';
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '/' && canStartRegex(out)) {
      mode = 'regex';
      regexInClass = false;
      escaped = false;
      out += ch;
      i += 1;
      continue;
    }

    out += ch;
    i += 1;
  }

  out = out.replace(/;}/g, '}');
  return out.trim();
}

function minifyJs(js) {
  return collapseJsWhitespace(stripJsComments(js));
}

function minifyHtml(html) {
  let out = html;
  out = out.replace(/<!--(?!\[if)[\s\S]*?-->/gi, '');
  out = out.replace(/>\s+</g, '><');
  return out.trim();
}

function inlineAssets(html, minCss, minJs) {
  let out = html;

  const cssLinkRegex = /<link\s+[^>]*rel=["']stylesheet["'][^>]*href=["']\.\/policybuilder\.css["'][^>]*>/i;
  const jsScriptRegex = /<script\s+[^>]*src=["']\.\/policybuilder\.js["'][^>]*><\/script>/i;

  if (!cssLinkRegex.test(out)) {
    throw new Error('Could not find policybuilder.css link tag in index.html');
  }

  if (!jsScriptRegex.test(out)) {
    throw new Error('Could not find policybuilder.js script tag in index.html');
  }

  out = out.replace(cssLinkRegex, `<style>${minCss}</style>`);
  const safeJs = minJs.replace(/<\/script/gi, '<\\/script');
  out = out.replace(jsScriptRegex, `<script>${safeJs}</script>`);

  return out;
}

async function run() {
  const [html, css, js] = await Promise.all([
    readFile(INDEX_PATH, 'utf8'),
    readFile(CSS_PATH, 'utf8'),
    readFile(JS_PATH, 'utf8')
  ]);

  const minCss = minifyCss(css);
  const minJs = minifyJs(js);
  const inlined = inlineAssets(html, minCss, minJs);
  const minifiedHtml = minifyHtml(inlined);

  await mkdir(path.dirname(outPath), { recursive: true });
  await writeFile(outPath, `${minifiedHtml}\n`, 'utf8');

  const srcBytes = Buffer.byteLength(html + css + js, 'utf8');
  const outBytes = Buffer.byteLength(minifiedHtml, 'utf8');
  const saved = srcBytes - outBytes;
  const percent = ((saved / srcBytes) * 100).toFixed(2);

  console.log(`Built offline HTML: ${path.relative(ROOT, outPath)}`);
  console.log(`Source bytes: ${srcBytes}`);
  console.log(`Output bytes: ${outBytes}`);
  console.log(`Saved: ${saved} bytes (${percent}%)`);
}

run().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
