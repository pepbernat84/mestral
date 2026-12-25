/**
 * src/services/calculations/formula-evaluator.ts
 * Safe, sandboxed mathematical formula parser and evaluator for calculated grade columns.
 * Supports standard arithmetic, percentages, parentheses, comparisons and spreadsheet functions
 * (MITJANA, MAX, MIN, SUMA, ROUND, SI).
 * Completely injection-proof: does not use eval() or Function().
 */

import { clean, roundTo } from './round';

/** Un nombre per al desglossament que veu el docent: coma decimal (8,75) i sense soroll binari. */
function caNumber(n: number): string {
  return String(clean(n)).replace('.', ',');
}

export interface FormulaEvaluationResult {
  value: number | null;
  error?: string;
  breakdown?: string;
}

export interface FormulaValidationResult {
  isValid: boolean;
  error?: string;
  /** La fórmula és correcta, però potser no diu el que el docent es pensa. */
  warning?: string;
  referencedVars: string[];
}

const FUNCTION_NAMES = new Set([
  'MITJANA', 'AVERAGE', 'AVG',
  'MAX', 'MIN',
  'SUMA', 'SUM',
  'ARRODONIR', 'ROUND',
  'SI', 'IF',
  'SQRT', 'ABS'
]);

/** Quants valors admet cada funció (mínim i màxim). */
const ARITY: Record<string, [number, number]> = {
  ARRODONIR: [1, 2], ROUND: [1, 2], SI: [2, 3], IF: [2, 3], SQRT: [1, 1], ABS: [1, 1],
};

/**
 * Extract all referenced variables (e.g. ['A1', 'A2']) from a formula string.
 */
export function extractVariables(formula: string): string[] {
  if (!formula || typeof formula !== 'string') return [];
  
  // Clean bracketed variables e.g. [A1] -> A1
  const cleaned = formula.replace(/\[([a-zA-Z0-9_]+)\]/g, '$1');
  
  // Matches tokens starting with letter followed by letters/digits, excluding known function names
  const tokens = cleaned.match(/\b[A-Za-z][A-Za-z0-9_]*\b/g) || [];
  
  const vars = new Set<string>();
  for (const token of tokens) {
    const upper = token.toUpperCase();
    if (!FUNCTION_NAMES.has(upper)) {
      vars.add(upper);
    }
  }
  
  return Array.from(vars);
}

/**
 * Coma decimal: «0,4*A1 + 0,6*A2» és com escriu un docent, i donava «Símbol inesperat: ','».
 *
 * Dins d'una funció la coma també separa els valors (MITJANA(A1, A2)), així que:
 *  - fora de les funcions, «dígit,dígit» és sempre un decimal;
 *  - dins d'una funció ho és si la fórmula separa els valors amb punt i coma
 *    (MITJANA(A1*0,4; A2)); si no, es queda com a separador, que és el que volia dir
 *    fins ara, i s'avisa (`ambiguous`).
 */
function normalizeDecimalCommas(formula: string): { text: string; ambiguous: boolean } {
  const usesSemicolon = formula.includes(';');
  /** Parèntesis oberts: true si són els d'una funció. */
  const stack: boolean[] = [];
  let out = '';
  let ambiguous = false;
  for (let i = 0; i < formula.length; i++) {
    const ch = formula[i];
    if (ch === '(') stack.push(/[A-Za-z]\s*$/.test(formula.slice(0, i)));
    else if (ch === ')') stack.pop();
    else if (ch === ',' && /\d/.test(formula[i + 1] ?? '') && /(?:^|[^A-Za-z0-9_.])\d+$/.test(formula.slice(0, i))) {
      if (!stack[stack.length - 1] || usesSemicolon) { out += '.'; continue; }
      ambiguous = true;
    }
    out += ch;
  }
  return { text: out, ambiguous };
}

/**
 * Preprocess formula: handles percentages (e.g. "40% * A1" -> "(0.4 * A1)" or "40% A1" -> "(0.4 * A1)")
 * and normalizes brackets [A1] -> A1.
 */
function preprocessFormula(formula: string): string {
  let res = normalizeDecimalCommas(formula.trim()).text
    .replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/≥/g, '>=').replace(/≤/g, '<=');
  
  // Replace brackets [A1] -> A1
  res = res.replace(/\[([a-zA-Z0-9_]+)\]/g, '$1');
  
  // Percentatge que multiplica el que ve darrere: "40% A1", "40% * A1" o "40%(A1+A2)" -> "0.4 * A1"
  // El lookahead deixa intacte el token següent i NO obre cap parèntesi: la multiplicació
  // ja té més prioritat que la suma al parser, així que "40% * A1 + 60% * A2" s'avalua bé.
  res = res.replace(/(\d+(?:\.\d+)?)\s*%\s*\*?\s*(?=[a-zA-Z0-9_(])/g, (_, num) => {
    const decimal = clean(parseFloat(num) / 100);
    return `${decimal} * `;
  });

  // Replace standalone percentage: 40% -> 0.4
  res = res.replace(/(\d+(?:\.\d+)?)\s*%/g, (_, num) => {
    return String(clean(parseFloat(num) / 100));
  });
  
  return res;
}

type TokenType = 'NUMBER' | 'VAR' | 'FUNC' | 'OP' | 'CMP' | 'LPAREN' | 'RPAREN' | 'COMMA';

interface Token {
  type: TokenType;
  value: string;
}

/**
 * Lexical tokenizer for formula strings.
 */
function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  
  const isDigit = (c: string) => (c >= '0' && c <= '9') || c === '.';
  const isAlpha = (c: string) => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_';
  
  while (i < expr.length) {
    const ch = expr[i];
    
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      i++;
      continue;
    }
    
    if (isDigit(ch)) {
      let num = '';
      while (i < expr.length && isDigit(expr[i])) {
        num += expr[i];
        i++;
      }
      if (!/^(\d+\.?\d*|\.\d+)$/.test(num)) throw new Error(`«${num}» no és un nombre vàlid`);
      tokens.push({ type: 'NUMBER', value: num });
      continue;
    }
    
    if (isAlpha(ch)) {
      let ident = '';
      while (i < expr.length && (isAlpha(expr[i]) || isDigit(expr[i]))) {
        ident += expr[i];
        i++;
      }
      const upper = ident.toUpperCase();
      if (FUNCTION_NAMES.has(upper)) {
        tokens.push({ type: 'FUNC', value: upper });
      } else {
        tokens.push({ type: 'VAR', value: upper });
      }
      continue;
    }
    
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      tokens.push({ type: 'OP', value: ch });
      i++;
      continue;
    }
    
    // Comparacions, per a SI(A1 >= 5; A1; A2)
    const cmp = /^(>=|<=|<>|!=|==|=|>|<)/.exec(expr.slice(i, i + 2))?.[0];
    if (cmp) {
      tokens.push({ type: 'CMP', value: cmp === '==' ? '=' : cmp === '!=' ? '<>' : cmp });
      i += cmp.length;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: ch });
      i++;
      continue;
    }
    
    if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ch });
      i++;
      continue;
    }
    
    if (ch === ',' || ch === ';') {
      tokens.push({ type: 'COMMA', value: ',' });
      i++;
      continue;
    }
    
    throw new Error(`Car\xe0cter no reconegut a la f\xf3rmula: '${ch}'`);
  }
  
  return tokens;
}

/**
 * Recursive descent AST parser & evaluator
 */
class FormulaParser {
  private tokens: Token[];
  private pos = 0;
  private vars: Record<string, number | null>;
  public breakdownTokens: string[] = [];
  /** Funció amb massa o massa pocs valors (només es diu en validar: les fórmules desades continuen igual). */
  public arityProblem: string | null = null;

  constructor(tokens: Token[], vars: Record<string, number | null>) {
    this.tokens = tokens;
    this.vars = vars;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  public parse(): number | null {
    if (this.tokens.length === 0) return null;
    const val = this.parseExpression();
    if (this.pos < this.tokens.length) {
      throw new Error(`S\xedmbol inesperat: '${this.peek()?.value}'`);
    }
    return val;
  }

  // Expression = Sum (('>=' | '<=' | '>' | '<' | '=' | '<>') Sum)?   → 1 (es compleix) o 0
  private parseExpression(): number | null {
    const left = this.parseSum();
    const tok = this.peek();
    if (!tok || tok.type !== 'CMP') return left;
    this.consume();
    this.breakdownTokens.push(` ${tok.value} `);
    const right = this.parseSum();
    if (left === null || right === null) return null;
    // Es comparen les notes que es veuen (dos decimals), com a la resta de l'app
    const a = roundTo(left, 2), b = roundTo(right, 2);
    const ok = tok.value === '>=' ? a >= b : tok.value === '<=' ? a <= b : tok.value === '>' ? a > b
      : tok.value === '<' ? a < b : tok.value === '=' ? a === b : a !== b;
    return ok ? 1 : 0;
  }

  // Sum = Term (('+' | '-') Term)*
  private parseSum(): number | null {
    let left = this.parseTerm();
    
    while (this.pos < this.tokens.length) {
      const tok = this.peek();
      if (tok && tok.type === 'OP' && (tok.value === '+' || tok.value === '-')) {
        this.consume();
        this.breakdownTokens.push(` ${tok.value} `);
        const right = this.parseTerm();
        
        if (left === null || right === null) {
          left = null;
        } else {
          left = tok.value === '+' ? left + right : left - right;
        }
      } else {
        break;
      }
    }
    
    return left;
  }

  // Term = Factor (('*' | '/') Factor)*
  private parseTerm(): number | null {
    let left = this.parseFactor();
    
    while (this.pos < this.tokens.length) {
      const tok = this.peek();
      if (tok && tok.type === 'OP' && (tok.value === '*' || tok.value === '/')) {
        this.consume();
        this.breakdownTokens.push(` ${tok.value} `);
        const right = this.parseFactor();
        
        if (left === null || right === null) {
          left = null;
        } else if (tok.value === '/') {
          if (right === 0) throw new Error("Divisi\xf3 per zero");
          left = left / right;
        } else {
          left = left * right;
        }
      } else {
        break;
      }
    }
    
    return left;
  }

  // Factor = ('+' | '-')? Primary ('^' Primary)*
  private parseFactor(): number | null {
    let unarySign = 1;
    const tok = this.peek();
    if (tok && tok.type === 'OP' && (tok.value === '+' || tok.value === '-')) {
      this.consume();
      if (tok.value === '-') {
        unarySign = -1;
        this.breakdownTokens.push('-');
      }
    }
    
    let base = this.parsePrimary();
    if (base !== null) base *= unarySign;
    
    while (this.pos < this.tokens.length) {
      const nextTok = this.peek();
      if (nextTok && nextTok.type === 'OP' && nextTok.value === '^') {
        this.consume();
        this.breakdownTokens.push(' ^ ');
        const exp = this.parsePrimary();
        if (base === null || exp === null) {
          base = null;
        } else {
          base = Math.pow(base, exp);
        }
      } else {
        break;
      }
    }
    
    return base;
  }

  // Primary = NUMBER | VAR | FUNC '(' args ')' | '(' Expression ')'
  private parsePrimary(): number | null {
    const tok = this.peek();
    if (!tok) throw new Error("Expressi\xf3 incompleta");
    
    if (tok.type === 'NUMBER') {
      this.consume();
      const num = parseFloat(tok.value);
      this.breakdownTokens.push(caNumber(num));
      return num;
    }
    
    if (tok.type === 'VAR') {
      this.consume();
      const varName = tok.value.toUpperCase();
      const val = this.vars[varName] !== undefined ? this.vars[varName] : null;
      this.breakdownTokens.push(val !== null && val !== undefined ? caNumber(roundTo(val, 2)) : '-');
      return val;
    }
    
    if (tok.type === 'FUNC') {
      this.consume();
      const funcName = tok.value;
      if (!this.peek() || this.peek()?.type !== 'LPAREN') {
        throw new Error(`S'esperava '(' despr\xe9s de la funci\xf3 ${funcName}`);
      }
      this.consume(); // consume '('
      this.breakdownTokens.push(`${funcName}(`);
      
      const args: (number | null)[] = [];
      if (this.peek() && this.peek()?.type !== 'RPAREN') {
        while (true) {
          const argVal = this.parseExpression();
          args.push(argVal);
          
          if (this.peek() && this.peek()?.type === 'COMMA') {
            this.consume();
            this.breakdownTokens.push('; '); // amb coma decimal, la coma separaria malament (8,5, 9)
          } else {
            break;
          }
        }
      }
      
      if (!this.peek() || this.peek()?.type !== 'RPAREN') {
        throw new Error(`S'esperava ')' per tancar la funci\xf3 ${funcName}`);
      }
      this.consume(); // consume ')'
      this.breakdownTokens.push(')');
      const [min, max] = ARITY[funcName] ?? [1, Infinity];
      if (args.length < min || args.length > max) this.arityProblem ??= `${funcName} necessita ${min === max ? (min === 1 ? '1 valor' : `${min} valors`) : max === Infinity ? 'almenys 1 valor' : `${min} o ${max} valors`}`;
      
      return this.evaluateFunction(funcName, args);
    }
    
    if (tok.type === 'LPAREN') {
      this.consume();
      this.breakdownTokens.push('(');
      const val = this.parseExpression();
      if (!this.peek() || this.peek()?.type !== 'RPAREN') {
        throw new Error("Par\xe8ntesi ')' de tancament no trobat");
      }
      this.consume();
      this.breakdownTokens.push(')');
      return val;
    }
    
    throw new Error(`Element no v\xe0lid: '${tok.value}'`);
  }

  private evaluateFunction(name: string, args: (number | null)[]): number | null {
    switch (name) {
      case 'MITJANA':
      case 'AVERAGE':
      case 'AVG': {
        const validNums = args.filter((x): x is number => x !== null && !isNaN(x));
        if (validNums.length === 0) return null;
        const sum = validNums.reduce((acc, curr) => acc + curr, 0);
        return sum / validNums.length;
      }
      case 'MAX': {
        const validNums = args.filter((x): x is number => x !== null && !isNaN(x));
        if (validNums.length === 0) return null;
        return Math.max(...validNums);
      }
      case 'MIN': {
        const validNums = args.filter((x): x is number => x !== null && !isNaN(x));
        if (validNums.length === 0) return null;
        return Math.min(...validNums);
      }
      case 'SUMA':
      case 'SUM': {
        const validNums = args.filter((x): x is number => x !== null && !isNaN(x));
        if (validNums.length === 0) return null;
        return validNums.reduce((acc, curr) => acc + curr, 0);
      }
      case 'ARRODONIR':
      case 'ROUND': {
        const val = args[0];
        if (val === null || val === undefined) return null;
        const decimals = args[1] !== null && args[1] !== undefined ? Math.max(0, Math.floor(args[1])) : 2;
        return roundTo(val, decimals);
      }
      case 'SI':
      case 'IF': {
        const cond = args[0];
        if (cond === null || cond === undefined) return null;
        return cond !== 0 ? args[1] ?? null : args[2] ?? null;
      }
      case 'SQRT': {
        const val = args[0];
        if (val === null || val === undefined || val < 0) return null;
        return Math.sqrt(val);
      }
      case 'ABS': {
        const val = args[0];
        if (val === null || val === undefined) return null;
        return Math.abs(val);
      }
      default:
        throw new Error(`Funci\xf3 no admesa: ${name}`);
    }
  }
}

/**
 * Validate a formula string and return referenced variables or syntax error.
 */
export function validateFormula(formula: string, availableVars?: string[]): FormulaValidationResult {
  if (!formula || !formula.trim()) {
    return { isValid: false, error: "La f\xf3rmula no pot estar buida", referencedVars: [] };
  }
  
  try {
    const preprocessed = preprocessFormula(formula);
    const tokens = tokenize(preprocessed);
    const referencedVars = extractVariables(formula);
    
    // Check if variables exist in availableVars
    if (availableVars && availableVars.length > 0) {
      const allowedSet = new Set(availableVars.map(v => v.toUpperCase()));
      for (const rv of referencedVars) {
        if (!allowedSet.has(rv.toUpperCase())) {
          return {
            isValid: false,
            error: `La variable '${rv}' no existeix entre les activitats de la classe.`,
            referencedVars
          };
        }
      }
    }
    
    // Prova amb notes inventades, totes diferents (amb totes iguals, «10/(A1-A2)» semblava una divisió per zero)
    const testVars: Record<string, number> = {};
    referencedVars.forEach((v, i) => { testVars[v] = 6.31 + i * 0.37; });
    
    const parser = new FormulaParser(tokens, testVars);
    parser.parse();
    if (parser.arityProblem) return { isValid: false, error: parser.arityProblem, referencedVars };
    
    return {
      isValid: true,
      referencedVars,
      ...(normalizeDecimalCommas(formula).ambiguous
        ? { warning: 'Dins d\'una funció, la coma separa els valors. Si volies un decimal, escriu-lo amb punt (0.4) o separa els valors amb punt i coma: MITJANA(A1*0,4; A2).' }
        : {}),
    };
  } catch (err: any) {
    return { isValid: false, error: err?.message || "Error sint\xe0ctic a la f\xf3rmula", referencedVars: [] };
  }
}

/**
 * Evaluate a formula with the provided student grade values.
 */
export function evaluateFormula(
  formula: string,
  variables: Record<string, number | null>,
  decimalPlaces = 2
): FormulaEvaluationResult {
  if (!formula || !formula.trim()) {
    return { value: null };
  }
  
  try {
    const preprocessed = preprocessFormula(formula);
    const tokens = tokenize(preprocessed);
    
    // Normalize keys in variables object to upper case
    const normalizedVars: Record<string, number | null> = {};
    for (const [k, v] of Object.entries(variables)) {
      normalizedVars[k.toUpperCase()] = v;
    }
    
    const parser = new FormulaParser(tokens, normalizedVars);
    const rawVal = parser.parse();
    
    if (rawVal === null || isNaN(rawVal)) {
      return { value: null, breakdown: parser.breakdownTokens.join('') };
    }
    
    const rounded = roundTo(rawVal, decimalPlaces);
    
    // En català i com a la resta de l'app: coma decimal i sense zeros sobrers («= 8,75», no «= 8.75»)
    const breakdown = `${parser.breakdownTokens.join('')} = ${caNumber(rounded)}`;
    
    return { value: rounded, breakdown };
  } catch (err: any) {
    return { value: null, error: err?.message || "Error en avaluar la f\xf3rmula" };
  }
}
