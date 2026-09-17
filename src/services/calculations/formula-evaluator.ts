/**
 * src/services/calculations/formula-evaluator.ts
 * Safe, sandboxed mathematical formula parser and evaluator for calculated grade columns.
 * Supports standard arithmetic, percentages, parentheses, and spreadsheet functions (MITJANA, MAX, MIN, SUMA, ROUND).
 * Completely injection-proof: does not use eval() or Function().
 */

export interface FormulaEvaluationResult {
  value: number | null;
  error?: string;
  breakdown?: string;
}

export interface FormulaValidationResult {
  isValid: boolean;
  error?: string;
  referencedVars: string[];
}

/**
 * Extract all referenced variables (e.g. ['A1', 'A2']) from a formula string.
 */
export function extractVariables(formula: string): string[] {
  if (!formula || typeof formula !== 'string') return [];
  
  // Clean bracketed variables e.g. [A1] -> A1
  const cleaned = formula.replace(/\[([a-zA-Z0-9_]+)\]/g, '$1');
  
  // Matches tokens starting with letter followed by letters/digits, excluding known function names
  const tokens = cleaned.match(/\b[A-Za-z][A-Za-z0-9_]*\b/g) || [];
  
  const functionNames = new Set([
    'MITJANA', 'AVERAGE', 'AVG',
    'MAX', 'MIN',
    'SUMA', 'SUM',
    'ARRODONIR', 'ROUND',
    'SI', 'IF',
    'SQRT', 'ABS'
  ]);
  
  const vars = new Set<string>();
  for (const token of tokens) {
    const upper = token.toUpperCase();
    if (!functionNames.has(upper)) {
      vars.add(upper);
    }
  }
  
  return Array.from(vars);
}

/**
 * Preprocess formula: handles percentages (e.g. "40% * A1" -> "(0.4 * A1)" or "40% A1" -> "(0.4 * A1)")
 * and normalizes brackets [A1] -> A1.
 */
function preprocessFormula(formula: string): string {
  let res = formula.trim();
  
  // Replace brackets [A1] -> A1
  res = res.replace(/\[([a-zA-Z0-9_]+)\]/g, '$1');
  
  // Percentatge que multiplica el que ve darrere: "40% A1", "40% * A1" o "40%(A1+A2)" -> "0.4 * A1"
  // El lookahead deixa intacte el token següent i NO obre cap parèntesi: la multiplicació
  // ja té més prioritat que la suma al parser, així que "40% * A1 + 60% * A2" s'avalua bé.
  res = res.replace(/(\d+(?:\.\d+)?)\s*%\s*\*?\s*(?=[a-zA-Z0-9_(])/g, (_, num) => {
    const decimal = parseFloat(num) / 100;
    return `${decimal} * `;
  });

  // Replace standalone percentage: 40% -> 0.4
  res = res.replace(/(\d+(?:\.\d+)?)\s*%/g, (_, num) => {
    return String(parseFloat(num) / 100);
  });
  
  return res;
}

type TokenType = 'NUMBER' | 'VAR' | 'FUNC' | 'OP' | 'LPAREN' | 'RPAREN' | 'COMMA';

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
  
  const funcs = new Set([
    'MITJANA', 'AVERAGE', 'AVG',
    'MAX', 'MIN',
    'SUMA', 'SUM',
    'ARRODONIR', 'ROUND',
    'SI', 'IF',
    'SQRT', 'ABS'
  ]);
  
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
      if (funcs.has(upper)) {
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

  // Expression = Term (('+' | '-') Term)*
  private parseExpression(): number | null {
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
      this.breakdownTokens.push(tok.value);
      return num;
    }
    
    if (tok.type === 'VAR') {
      this.consume();
      const varName = tok.value.toUpperCase();
      const val = this.vars[varName] !== undefined ? this.vars[varName] : null;
      this.breakdownTokens.push(val !== null && val !== undefined ? String(Math.round(val * 100) / 100) : '-');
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
            this.breakdownTokens.push(', ');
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
        const factor = Math.pow(10, decimals);
        return Math.round(val * factor) / factor;
      }
      case 'SI':
      case 'IF': {
        const cond = args[0];
        if (cond === null || cond === undefined) return null;
        return cond !== 0 ? args[1] : (args.length > 2 ? args[2] : null);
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
    
    // Test evaluation with dummy 5s to check syntax integrity
    const testVars: Record<string, number> = {};
    referencedVars.forEach(v => { testVars[v] = 5; });
    
    const parser = new FormulaParser(tokens, testVars);
    parser.parse();
    
    return { isValid: true, referencedVars };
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
    
    // Round to decimalPlaces
    const factor = Math.pow(10, decimalPlaces);
    const rounded = Math.round(rawVal * factor) / factor;
    
    const breakdown = `${parser.breakdownTokens.join('')} = ${rounded.toFixed(decimalPlaces)}`;
    
    return { value: rounded, breakdown };
  } catch (err: any) {
    return { value: null, error: err?.message || "Error en avaluar la f\xf3rmula" };
  }
}
