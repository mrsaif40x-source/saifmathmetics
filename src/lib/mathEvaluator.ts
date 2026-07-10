import * as math from "mathjs";
import { LimitOperator, LimitResult } from "../types";

// Helper to safely parse limit targets like "pi", "pi/2", "inf", "-inf", "2*pi"
export function parseTarget(targetStr: string): number {
  const clean = targetStr.trim().toLowerCase();
  if (clean === "inf" || clean === "infinity" || clean === "∞") {
    return Infinity;
  }
  if (clean === "-inf" || clean === "-infinity" || clean === "-∞") {
    return -Infinity;
  }
  if (!clean) return 0;

  try {
    const val = math.evaluate(clean);
    if (typeof val === "number") return val;
    if (val && typeof val.toNumber === "function") return val.toNumber();
    return Number(val);
  } catch {
    return 0;
  }
}

// Convert radian angle string to degrees or vice versa
export function convertAngle(valStr: string, fromUnit: "degree" | "radian"): { degree: string; radian: string } {
  try {
    if (fromUnit === "degree") {
      const deg = parseFloat(valStr);
      if (isNaN(deg)) return { degree: valStr, radian: "" };
      const rad = (deg * Math.PI) / 180;
      // Format radian elegantly
      let radStr = rad.toFixed(5);
      if (Math.abs(deg - 180) < 1e-4) radStr = "pi";
      else if (Math.abs(deg - 90) < 1e-4) radStr = "pi/2";
      else if (Math.abs(deg - 360) < 1e-4) radStr = "2*pi";
      else if (Math.abs(deg - 270) < 1e-4) radStr = "3*pi/2";
      return { degree: valStr, radian: radStr };
    } else {
      // From radian
      const rad = parseTarget(valStr);
      const deg = (rad * 180) / Math.PI;
      return { degree: deg.toFixed(2), radian: valStr };
    }
  } catch {
    return { degree: "", radian: "" };
  }
}

export function evaluateLimit(
  expression: string,
  targetStr: string,
  operator: LimitOperator
): LimitResult {
  const targetVal = parseTarget(targetStr);

  let compiled: math.EvalFunction;
  try {
    // Standardize syntax (e.g. convert common e^x and ln/log formats)
    let cleanExpr = expression
      .replace(/e\^x/gi, "exp(x)")
      .replace(/ln\(/gi, "log(") // Math.js log is natural log
      .replace(/log10\(/gi, "log10(");
    
    compiled = math.compile(cleanExpr);
  } catch (err) {
    return {
      success: false,
      operator,
      expression,
      targetStr,
      targetVal,
      evaluatedValue: "Error: Invalid Expression",
      lhl: "Error",
      rhl: "Error",
      isDne: true,
      points: [],
      lhlPoints: [],
      rhlPoints: []
    };
  }

  // Safe evaluation helper
  const evalAt = (x: number): number | null => {
    try {
      const scope = { x };
      const res = compiled.evaluate(scope);
      if (typeof res === "number") {
        if (isNaN(res) || !isFinite(res)) {
          if (res === Infinity || res === -Infinity) return res;
          return null;
        }
        return res;
      }
      if (res && typeof res.toNumber === "function") {
        const num = res.toNumber();
        return isNaN(num) ? null : num;
      }
      if (res && res.isComplex) {
        if (Math.abs(res.im) < 1e-9) return res.re;
        return null;
      }
      return null;
    } catch {
      return null;
    }
  };

  // 1. Calculate Left Hand Limit (LHL)
  let lhlVal = "DNE";
  const lhlSequence: { x: number; y: number }[] = [];
  if (targetVal !== -Infinity) {
    if (targetVal === Infinity) {
      // x -> inf, LHS is just values going up to large positive numbers
      const steps = [10, 100, 1000, 10000, 100000, 1000000];
      const vals = steps.map(x => ({ x, y: evalAt(x) })).filter(p => p.y !== null) as { x: number; y: number }[];
      lhlSequence.push(...vals);
      lhlVal = determineConvergence(vals.map(p => p.y));
    } else {
      // Finite target, LHS approaches from left: targetVal - delta
      const deltas = [0.1, 0.01, 0.001, 0.0001, 1e-5, 1e-6, 1e-7];
      const vals = deltas.map(d => {
        const x = targetVal - d;
        return { x, y: evalAt(x) };
      }).filter(p => p.y !== null) as { x: number; y: number }[];
      lhlSequence.push(...vals);
      lhlVal = determineConvergence(vals.map(p => p.y));
    }
  }

  // 2. Calculate Right Hand Limit (RHL)
  let rhlVal = "DNE";
  const rhlSequence: { x: number; y: number }[] = [];
  if (targetVal !== Infinity) {
    if (targetVal === -Infinity) {
      // x -> -inf, RHS is just values going down to large negative numbers
      const steps = [-10, -100, -1000, -10000, -100000, -1000000];
      const vals = steps.map(x => ({ x, y: evalAt(x) })).filter(p => p.y !== null) as { x: number; y: number }[];
      rhlSequence.push(...vals);
      rhlVal = determineConvergence(vals.map(p => p.y));
    } else {
      // Finite target, RHS approaches from right: targetVal + delta
      const deltas = [0.1, 0.01, 0.001, 0.0001, 1e-5, 1e-6, 1e-7];
      const vals = deltas.map(d => {
        const x = targetVal + d;
        return { x, y: evalAt(x) };
      }).filter(p => p.y !== null) as { x: number; y: number }[];
      rhlSequence.push(...vals);
      rhlVal = determineConvergence(vals.map(p => p.y));
    }
  }

  // 3. Overall limit evaluation based on operator
  let finalLimit = "DNE";
  let isDne = false;
  let dneReason = "";

  if (operator === "lim x->a") {
    if (targetVal === Infinity) {
      finalLimit = lhlVal;
    } else if (targetVal === -Infinity) {
      finalLimit = rhlVal;
    } else {
      // Both LHL and RHL must match
      if (lhlVal === "DNE" || rhlVal === "DNE") {
        isDne = true;
        finalLimit = "DNE";
        dneReason = "One or both one-sided limits do not exist.";
      } else {
        const lNum = parseFloat(lhlVal);
        const rNum = parseFloat(rhlVal);
        
        if (lhlVal === rhlVal) {
          finalLimit = lhlVal;
        } else if (!isNaN(lNum) && !isNaN(rNum) && Math.abs(lNum - rNum) < 1e-4) {
          finalLimit = ((lNum + rNum) / 2).toFixed(5).replace(/\.?0+$/, "");
        } else {
          isDne = true;
          finalLimit = "DNE";
          dneReason = `LHL (${lhlVal}) and RHL (${rhlVal}) do not converge to the same value.`;
        }
      }
    }
  } else if (operator === "x->a+") {
    finalLimit = rhlVal;
    if (finalLimit === "DNE") {
      isDne = true;
      dneReason = "Right-hand limit does not exist.";
    }
  } else if (operator === "x->a-") {
    finalLimit = lhlVal;
    if (finalLimit === "DNE") {
      isDne = true;
      dneReason = "Left-hand limit does not exist.";
    }
  } else if (operator === "x->inf") {
    finalLimit = lhlVal;
    if (finalLimit === "DNE") {
      isDne = true;
      dneReason = "Limit as x approaches infinity does not converge.";
    }
  } else if (operator === "x->-inf") {
    finalLimit = rhlVal;
    if (finalLimit === "DNE") {
      isDne = true;
      dneReason = "Limit as x approaches negative infinity does not converge.";
    }
  }

  // 4. Generate beautiful dynamic plotting points
  const points: { x: number; y: number }[] = [];
  
  if (isFinite(targetVal)) {
    // Local plot around targetVal
    const minX = targetVal - 4;
    const maxX = targetVal + 4;
    const step = 0.05;

    for (let x = minX; x <= maxX; x += step) {
      // Avoid exact singularity division by zero points to prevent rendering crash, Plotly handles NaN fine.
      if (Math.abs(x - targetVal) < 1e-5) {
        continue;
      }
      const y = evalAt(x);
      if (y !== null && isFinite(y)) {
        points.push({ x, y });
      }
    }
  } else {
    // Infinite target plot
    const minX = -10;
    const maxX = 10;
    const step = 0.1;
    for (let x = minX; x <= maxX; x += step) {
      const y = evalAt(x);
      if (y !== null && isFinite(y)) {
        points.push({ x, y });
      }
    }
  }

  // Exact target point status (open or closed circle)
  const exactY = isFinite(targetVal) ? evalAt(targetVal) : null;

  return {
    success: true,
    operator,
    expression,
    targetStr,
    targetVal,
    evaluatedValue: finalLimit,
    lhl: lhlVal,
    rhl: rhlVal,
    isDne,
    dneReason,
    points,
    lhlPoints: lhlSequence,
    rhlPoints: rhlSequence,
    exactPoint: isFinite(targetVal) ? { x: targetVal, y: exactY } : undefined
  };
}

// Convergence detection logic
function determineConvergence(sequence: number[]): string {
  if (sequence.length === 0) return "DNE";

  const lastIndex = sequence.length - 1;
  const lastVal = sequence[lastIndex];

  // Check for divergence to positive infinity
  if (lastVal > 1e4 && sequence[lastIndex] > sequence[Math.max(0, lastIndex - 2)]) {
    return "Infinity";
  }

  // Check for divergence to negative infinity
  if (lastVal < -1e4 && sequence[lastIndex] < sequence[Math.max(0, lastIndex - 2)]) {
    return "-Infinity";
  }

  // Check if sequence is oscillating wildly
  if (sequence.length >= 4) {
    let diffs = [];
    for (let i = 1; i < sequence.length; i++) {
      diffs.push(Math.abs(sequence[i] - sequence[i - 1]));
    }
    const averageDiff = diffs.reduce((a, b) => a + b, 0) / diffs.length;
    // Oscillating and not converging
    if (averageDiff > 0.5 && Math.abs(sequence[lastIndex] - sequence[lastIndex - 1]) > 0.1) {
      return "DNE";
    }
  }

  // Normal numerical limit check: convergence of final elements
  if (sequence.length >= 2) {
    const diff = Math.abs(sequence[lastIndex] - sequence[lastIndex - 1]);
    if (diff < 1e-3) {
      // Clean up rounding errors (e.g., 2.000003 -> 2)
      return roundNicely(lastVal);
    }
  }

  return roundNicely(lastVal);
}

function roundNicely(val: number): string {
  if (!isFinite(val)) {
    if (val === Infinity) return "Infinity";
    if (val === -Infinity) return "-Infinity";
    return "DNE";
  }
  // Try rounding to various decimal places to find a clean fraction or integer representation
  for (let dec = 0; dec <= 5; dec++) {
    const factor = Math.pow(10, dec);
    const rounded = Math.round(val * factor) / factor;
    if (Math.abs(val - rounded) < 1e-6) {
      return rounded.toString();
    }
  }
  return val.toFixed(5).replace(/\.?0+$/, "");
}
