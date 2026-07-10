import { useState, useEffect } from "react";
import { Language, LimitOperator, LimitResult, PresetExpression, ExplanationResponse, RecentCalculation } from "./types";
import { evaluateLimit, convertAngle } from "./lib/mathEvaluator";
import MathRenderer from "./components/MathRenderer";
import LimitGraph from "./components/LimitGraph";
import ExplanationCard from "./components/ExplanationCard";
import {
  Calculator,
  Languages,
  Compass,
  Sparkles,
  RefreshCw,
  Sun,
  Moon,
  Info,
  Sliders,
  Play,
  History,
  Trash2
} from "lucide-react";

const PRESETS: PresetExpression[] = [
  {
    expression: "(x^2 - 1) / (x - 1)",
    target: "1",
    operator: "lim x->a",
    nameEn: "Removable Singularity (0/0)",
    nameBn: "অপসারণযোগ্য বিচ্ছিন্নতা (0/0 আকার)",
  },
  {
    expression: "sin(x) / x",
    target: "0",
    operator: "lim x->a",
    nameEn: "Trigonometric Limit Formula",
    nameBn: "আদর্শ ত্রিকোণমিতিক লিমিট",
  },
  {
    expression: "(x^2 - 4) / (x - 2)",
    target: "2",
    operator: "lim x->a",
    nameEn: "Factoring Method (0/0)",
    nameBn: "উৎপাদকে বিশ্লেষণ পদ্ধতি (0/0)",
  },
  {
    expression: "(sqrt(x) - 1) / (x - 1)",
    target: "1",
    operator: "lim x->a",
    nameEn: "Algebraic Rationalization (0/0)",
    nameBn: "অনুবন্ধী দ্বারা গুণন (0/0 আকার)",
  },
  {
    expression: "(1 - cos(x)) / x^2",
    target: "0",
    operator: "lim x->a",
    nameEn: "Trigonometric Form (1-cos x)/x²",
    nameBn: "ত্রিকোণমিতিক ফর্মুলা (1-cos x)/x²",
  },
  {
    expression: "x * sin(1 / x)",
    target: "0",
    operator: "lim x->a",
    nameEn: "Squeeze Theorem Limit",
    nameBn: "স্যান্ডউইচ উপপাদ্য (Squeeze Theorem)",
  },
  {
    expression: "1 / x",
    target: "0",
    operator: "lim x->a",
    nameEn: "Infinite Discontinuity (DNE)",
    nameBn: "অসীম বিচ্ছিন্নতা (DNE)",
  },
  {
    expression: "(2*x^2 + 3) / (x^2 - 5*x)",
    target: "inf",
    operator: "x->inf",
    nameEn: "Rational Function at Infinity",
    nameBn: "অসীমে মূলদ ভগ্নাংশের লিমিট",
  },
  {
    expression: "log(x)",
    target: "0",
    operator: "x->a+",
    nameEn: "One-Sided Logarithmic Limit",
    nameBn: "একমুখী লগারিদমিক লিমিট",
  },
  {
    expression: "exp(x)",
    target: "-inf",
    operator: "x->-inf",
    nameEn: "Exponential Decay at -Infinity",
    nameBn: "ঋণাত্মক অসীমে সূচকীয় ক্ষয়",
  }
];

const formatOperatorDisplay = (op: LimitOperator, target: string) => {
  const targetFormatted = target === "inf" ? "∞" : target === "-inf" ? "-∞" : target;
  if (op === "lim x->a") return `lim x→${targetFormatted}`;
  if (op === "x->a+") return `lim x→${targetFormatted}⁺`;
  if (op === "x->a-") return `lim x→${targetFormatted}⁻`;
  if (op === "x->inf") return `lim x→∞`;
  if (op === "x->-inf") return `lim x→-∞`;
  return `lim x→${targetFormatted}`;
};

const formatOperatorLaTexSubscript = (op: LimitOperator, target: string) => {
  const targetFormatted = target === "inf" ? "\\infty" : target === "-inf" ? "-\\infty" : target;
  if (op === "lim x->a") return `x \\to ${targetFormatted}`;
  if (op === "x->a+") return `x \\to ${targetFormatted}^+`;
  if (op === "x->a-") return `x \\to ${targetFormatted}^-`;
  if (op === "x->inf") return `x \\to \\infty`;
  if (op === "x->-inf") return `x \\to -\\infty`;
  return `x \\to ${targetFormatted}`;
};

export default function App() {
  const [language, setLanguage] = useState<Language>("en");
  const [theme, setTheme] = useState<"light" | "dark">(
    () => (localStorage.getItem("theme") as "light" | "dark") || "dark"
  );
  const [recentCalculations, setRecentCalculations] = useState<RecentCalculation[]>([]);
  
  // Input fields
  const [expression, setExpression] = useState("(x^2 - 1) / (x - 1)");
  const [operator, setOperator] = useState<LimitOperator>("lim x->a");
  const [targetX, setTargetX] = useState("1");
  
  // Angle inputs
  const [isAngleMode, setIsAngleMode] = useState(false);
  const [degValue, setDegValue] = useState("57.29");
  const [radValue, setRadValue] = useState("1");

  // Output calculations
  const [result, setResult] = useState<LimitResult | null>(null);
  const [explanation, setExplanation] = useState<ExplanationResponse | null>(null);
  const [isExplaining, setIsExplaining] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Helper translations function
  const t = (en: string, bn: string) => (language === "bn" ? bn : en);

  // Auto-detect if angle mode should be suggested/enabled (e.g. contains trig functions)
  useEffect(() => {
    const hasTrig = /sin|cos|tan|sec|csc|cot/i.test(expression);
    if (hasTrig && !isAngleMode) {
      setIsAngleMode(true);
      // Synchronize angle inputs
      const { degree, radian } = convertAngle(targetX, "radian");
      setRadValue(targetX);
      setDegValue(degree);
    }
  }, [expression]);

  // Synchronize theme state with DOM and localStorage
  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem("theme", theme);
  }, [theme]);

  // Load recent calculations on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem("recent_limit_calculations");
      if (stored) {
        setRecentCalculations(JSON.parse(stored));
      }
    } catch (e) {
      console.error("Failed to load recent calculations", e);
    }
  }, []);

  // Sync inputs when selecting a preset
  const selectPreset = (preset: PresetExpression) => {
    setExpression(preset.expression);
    setOperator(preset.operator);
    setTargetX(preset.target);
    
    // Automatically set up angle support if applicable
    const hasTrig = /sin|cos|tan|sec|csc|cot/i.test(preset.expression);
    setIsAngleMode(hasTrig);
    if (hasTrig) {
      const { degree, radian } = convertAngle(preset.target, "radian");
      setRadValue(preset.target);
      setDegValue(degree);
    }
  };

  // Live conversion for Radian -> Degree
  const handleRadChange = (val: string) => {
    setRadValue(val);
    setTargetX(val);
    const conv = convertAngle(val, "radian");
    if (conv.degree) {
      setDegValue(conv.degree);
    }
  };

  // Live conversion for Degree -> Radian
  const handleDegChange = (val: string) => {
    setDegValue(val);
    const conv = convertAngle(val, "degree");
    if (conv.radian) {
      setRadValue(conv.radian);
      setTargetX(conv.radian);
    }
  };

  // Unified master calculation runner
  const performCalculation = async (expr: string, targ: string, op: LimitOperator, angleMode: boolean) => {
    setErrorMsg("");
    
    // Calculate numerically on client first for instant interactive graphing
    const numericRes = evaluateLimit(expr, targ, op);
    
    if (!numericRes.success) {
      setErrorMsg(t("Error evaluating limit expression. Please check syntax.", "লিমিট রাশিটি হিসাব করতে ব্যর্থ হয়েছে। দয়া করে সিনট্যাক্স চেক করুন।"));
      return;
    }
    
    setResult(numericRes);

    // Save to recent calculations
    const newItem: RecentCalculation = {
      expression: expr,
      target: targ,
      operator: op,
      timestamp: Date.now()
    };
    setRecentCalculations(prev => {
      const filtered = prev.filter(item => 
        !(item.expression === expr && item.target === targ && item.operator === op)
      );
      const updated = [newItem, ...filtered].slice(0, 5);
      localStorage.setItem("recent_limit_calculations", JSON.stringify(updated));
      return updated;
    });

    // Fetch deep symbolic mathematical explanation from full-stack Gemini API
    setIsExplaining(true);
    setExplanation(null);
    try {
      const res = await fetch("/api/explain-limit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          expression: expr,
          target: targ,
          operator: op,
          angleUnit: angleMode ? "Degree & Radian" : "Radian",
          language,
        }),
      });

      if (!res.ok) {
        throw new Error("Failed to retrieve explanation from server.");
      }

      const data = await res.json();
      setExplanation(data);
    } catch (err: any) {
      console.error(err);
      // Fallback local explanation if API fails or lacks key
      setExplanation({
        success: true,
        latexFormula: `\\lim_{${formatOperatorLaTexSubscript(op, targ)}} ${expr}`,
        exactAnswer: numericRes.evaluatedValue,
        isDNE: numericRes.isDne,
        dneReason: numericRes.dneReason || "",
        steps: [
          t("Step 1: Analyzed function structure.", "ধাপ ১: ফাংশনের গঠন বিশ্লেষণ করা হলো।"),
          t(`Step 2: Evaluated limit numerically to be roughly ${numericRes.evaluatedValue}.`, `ধাপ ২: গাণিতিকভাবে লিমিটের আসন্ন মান প্রায় ${numericRes.evaluatedValue} পাওয়া গেল।`),
        ],
        fullExplanationMarkdown: t(
          `### Numerical Convergence\n- Left-hand limit (LHL): $${numericRes.lhl}$\n- Right-hand limit (RHL): $${numericRes.rhl}$\n\nSince the left and right values are evaluated around $x = ${targ}$, we observe convergence towards $${numericRes.evaluatedValue}$.`,
          `### গাণিতিক অভিসৃতি বিশ্লেষণ\n- বামমুখী লিমিট (LHL): $${numericRes.lhl}$\n- ডানমুখী লিমিট (RHL): $${numericRes.rhl}$\n\nযেহেতু $x = ${targ}$ বিন্দুর দুই পাশে ফাংশনটির মানসমূহ $${numericRes.evaluatedValue}$ এর কাছাকাছি পৌঁছাচ্ছে, তাই বলা যায় লিমিটটির মান $${numericRes.evaluatedValue}$।`
        ),
      });
    } finally {
      setIsExplaining(false);
    }
  };

  // Click handler to select and calculate recent calculation
  const selectRecentCalculation = (calc: RecentCalculation) => {
    setExpression(calc.expression);
    setOperator(calc.operator);
    setTargetX(calc.target);
    const hasTrig = /sin|cos|tan|sec|csc|cot/i.test(calc.expression);
    setIsAngleMode(hasTrig);
    if (hasTrig) {
      const { degree, radian } = convertAngle(calc.target, "radian");
      setRadValue(calc.target);
      setDegValue(degree);
    }
    performCalculation(calc.expression, calc.target, calc.operator, hasTrig);
  };

  const handleCalculate = () => {
    performCalculation(expression, targetX, operator, isAngleMode);
  };

  const handleReset = () => {
    setExpression("(x^2 - 1) / (x - 1)");
    setOperator("lim x->a");
    setTargetX("1");
    setIsAngleMode(false);
    setDegValue("57.29");
    setRadValue("1");
    setResult(null);
    setExplanation(null);
    setErrorMsg("");
  };

  return (
    <div className="min-h-screen relative overflow-hidden font-sans pb-16 transition-colors duration-200">
      
      {/* Background Orbs */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-indigo-500/10 blur-[120px] dark:bg-indigo-600/10 pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-pink-500/10 blur-[120px] dark:bg-pink-600/10 pointer-events-none" />

      {/* Main Header / Navigation */}
      <header className="sticky top-0 z-50 w-full bg-white/70 dark:bg-slate-950/70 backdrop-blur-md border-b border-slate-200/50 dark:border-slate-800/50 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-pink-500 text-white shadow-lg shadow-indigo-500/30">
              <Calculator className="w-5.5 h-5.5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight bg-gradient-to-r from-slate-900 to-indigo-950 dark:from-white dark:to-slate-100 bg-clip-text text-transparent">
                {t("Limit Visualizer", "লিমিট ভিজ্যুয়ালাইজার")}
              </h1>
              <p className="text-[10px] sm:text-xs text-slate-500 font-medium">
                {t("Pedagogical Calculus Platform", "ধাপ-বাই-ধাপ ক্যালকুলাস প্ল্যাটফর্ম")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Language Selection */}
            <button
              onClick={() => setLanguage(language === "en" ? "bn" : "en")}
              id="language-toggle-btn"
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all border border-slate-200/50 dark:border-slate-700/50 shadow-sm"
              title={t("Switch Language", "ভাষা পরিবর্তন করুন")}
            >
              <Languages className="w-4 h-4" />
              <span>{language === "en" ? "বাংলা" : "English"}</span>
            </button>

            {/* Light/Dark Toggle */}
            <button
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              id="theme-toggle-btn"
              className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-all border border-slate-200/50 dark:border-slate-700/50 shadow-sm"
              title={t("Toggle Mode", "থিম পরিবর্তন করুন")}
            >
              {theme === "dark" ? <Sun className="w-4.5 h-4.5 text-amber-400" /> : <Moon className="w-4.5 h-4.5 text-slate-600" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Grid: Configuration & Inputs (5 Cols) */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Preset Expressions Panel */}
          <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl p-6 border border-slate-200/50 dark:border-slate-800/50 shadow-xl">
            <h2 className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-3 flex items-center gap-1.5">
              <Compass className="w-4 h-4" />
              {t("Explore Classic Presets", "ক্যালকুলাস উদাহরণ")}
            </h2>
            <div className="grid grid-cols-1 gap-2 max-h-[200px] overflow-y-auto pr-1 custom-scrollbar">
              {PRESETS.map((preset, idx) => (
                <button
                  key={idx}
                  onClick={() => selectPreset(preset)}
                  className={`text-left p-3 rounded-xl border text-xs transition-all flex justify-between items-center group ${
                    expression === preset.expression && operator === preset.operator && targetX === preset.target
                      ? "bg-indigo-500/10 dark:bg-indigo-400/10 border-indigo-500 dark:border-indigo-400/60"
                      : "bg-slate-50/50 dark:bg-slate-950/20 border-slate-150 dark:border-slate-800/40 hover:bg-slate-100/55 dark:hover:bg-slate-800/40"
                  }`}
                >
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                      {t(preset.nameEn, preset.nameBn)}
                    </p>
                    <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                      {formatOperatorDisplay(preset.operator, preset.target)}: f(x) = {preset.expression}
                    </p>
                  </div>
                  <Play className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-500 group-hover:translate-x-0.5 transition-all opacity-0 group-hover:opacity-100" />
                </button>
              ))}
            </div>
          </div>

          {/* Recent Calculations Panel */}
          <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl p-6 border border-slate-200/50 dark:border-slate-800/50 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                <History className="w-4 h-4" />
                {t("Recent Calculations", "সাম্প্রতিক হিসাবসমূহ")}
              </h2>
              {recentCalculations.length > 0 && (
                <button
                  onClick={() => {
                    setRecentCalculations([]);
                    localStorage.removeItem("recent_limit_calculations");
                  }}
                  className="text-[10px] font-bold text-rose-500 hover:text-rose-600 flex items-center gap-1 transition-colors"
                  title={t("Clear History", "ইতিহাস মুছুন")}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t("Clear", "মুছুন")}</span>
                </button>
              )}
            </div>
            {recentCalculations.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500 italic py-2 text-center">
                {t("No recent calculations yet.", "কোনো সাম্প্রতিক হিসাব পাওয়া যায়নি।")}
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 max-h-[160px] overflow-y-auto pr-1 custom-scrollbar">
                {recentCalculations.map((calc, idx) => (
                  <button
                    key={idx}
                    onClick={() => selectRecentCalculation(calc)}
                    className="text-left p-2.5 rounded-xl border text-xs bg-slate-50/50 dark:bg-slate-950/20 border-slate-150 dark:border-slate-800/40 hover:bg-slate-100/55 dark:hover:bg-slate-800/40 transition-all flex justify-between items-center group"
                  >
                    <div className="font-mono text-[10px] text-slate-600 dark:text-slate-350 overflow-hidden text-ellipsis whitespace-nowrap">
                      <span className="text-indigo-600 dark:text-indigo-400 font-bold mr-1">
                        {formatOperatorDisplay(calc.operator, calc.target)}:
                      </span>
                      <span>f(x) = {calc.expression}</span>
                    </div>
                    <Play className="w-3 h-3 text-slate-400 group-hover:text-indigo-500 group-hover:translate-x-0.5 transition-all shrink-0 ml-1.5 opacity-0 group-hover:opacity-100" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Calculator Input Form */}
          <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl p-6 border border-slate-200/50 dark:border-slate-800/50 shadow-xl space-y-5">
            <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Sliders className="w-5 h-5 text-indigo-500" />
              {t("Input Parameters", "প্যারামিটার ইনপুট")}
            </h2>

            {/* Formula Expression Field */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t("Function f(x)", "ফাংশন f(x)")}
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={expression}
                  onChange={e => setExpression(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 text-slate-900 dark:text-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="e.g. (x^2 - 1) / (x - 1)"
                />
              </div>
              <p className="text-[10px] text-slate-400 flex items-center gap-1 leading-normal">
                <Info className="w-3 h-3 shrink-0" />
                <span>
                  {t(
                    "Supports standard operators, sin(x), cos(x), tan(x), log(x) [ln], exp(x) [e^x], sqrt(x), abs(x).",
                    "চিহ্নসমূহ: sin(x), cos(x), log(x), exp(x), sqrt(x), abs(x) ইত্যাদি।"
                  )}
                </span>
              </p>
            </div>

            {/* Operator and Limit Target in Side-by-Side row */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t("Operator", "লিমিট অপারেটর")}
                </label>
                <select
                  value={operator}
                  onChange={e => {
                    const op = e.target.value as LimitOperator;
                    setOperator(op);
                    if (op === "x->inf") setTargetX("inf");
                    else if (op === "x->-inf") setTargetX("-inf");
                    else if (targetX === "inf" || targetX === "-inf") setTargetX("0");
                  }}
                  className="w-full px-3 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="lim x->a">lim x → a</option>
                  <option value="x->a+">lim x → a⁺</option>
                  <option value="x->a-">lim x → a⁻</option>
                  <option value="x->inf">lim x → ∞</option>
                  <option value="x->-inf">lim x → -∞</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t("Approaching Target (a)", "অগ্রসর বিন্দু (a)")}
                </label>
                <input
                  type="text"
                  value={targetX}
                  disabled={operator === "x->inf" || operator === "x->-inf"}
                  onChange={e => {
                    setTargetX(e.target.value);
                    if (isAngleMode) {
                      const conv = convertAngle(e.target.value, "radian");
                      if (conv.degree) setDegValue(conv.degree);
                    }
                  }}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 text-slate-900 dark:text-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
                  placeholder="e.g. 1, pi/2, inf"
                />
              </div>
            </div>

            {/* Angle Support Interface */}
            <div className="border-t border-slate-150 dark:border-slate-800/80 pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Compass className="w-4 h-4 text-emerald-500" />
                  {t("Angle Support Mode", "কোণ রূপান্তরকরণ সমর্থন")}
                </span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAngleMode}
                    onChange={e => setIsAngleMode(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 dark:bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
                </label>
              </div>

              {isAngleMode && (
                <div className="grid grid-cols-2 gap-4 bg-emerald-500/5 dark:bg-emerald-400/5 border border-emerald-500/20 dark:border-emerald-400/10 p-3.5 rounded-xl transition-all">
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">
                      {t("Radian Unit", "রেডিয়ান")}
                    </span>
                    <input
                      type="text"
                      value={radValue}
                      onChange={e => handleRadChange(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-950 dark:text-white font-mono text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">
                      {t("Degree Unit", "ডিগ্রি")}
                    </span>
                    <div className="relative flex items-center">
                      <input
                        type="text"
                        value={degValue}
                        onChange={e => handleDegChange(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-950 dark:text-white font-mono text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                      />
                      <span className="absolute right-2 text-slate-400 font-mono text-xs">°</span>
                    </div>
                  </div>
                  <div className="col-span-2 text-[10px] text-emerald-600/80 dark:text-emerald-400/80 font-medium text-center">
                    {t(
                      "✓ Synchronized. Calculus uses Radian as mathematically required.",
                      "✓ উভয় কোণ সমান। ক্যালকুলাস সমীকরণে রেডিয়ান কোণ ব্যবহার করা হবে।"
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Error Message */}
            {errorMsg && (
              <div className="bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-400 text-xs px-4 py-2.5 rounded-xl font-medium">
                {errorMsg}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex gap-3">
              <button
                onClick={handleCalculate}
                id="calculate-limit-btn"
                className="flex-1 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-600 text-white font-semibold text-xs py-3.5 px-4 rounded-xl shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/30 transition-all flex items-center justify-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5 animate-spin-slow" />
                {t("Calculate", "হিসাব করুন")}
              </button>
              <button
                onClick={handleReset}
                id="reset-inputs-btn"
                className="px-4 py-3.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs rounded-xl transition-all border border-slate-200/40 dark:border-slate-700/50"
              >
                {t("Reset", "রিসেট")}
              </button>
            </div>
          </div>
        </div>

        {/* Right Grid: Visual Output & Math Representation (7 Cols) */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* Main Calculation Output Panel / Placeholder */}
          {!result ? (
            <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl p-8 border border-slate-200/50 dark:border-slate-800/50 shadow-xl flex flex-col items-center justify-center text-center min-h-[400px]">
              <div className="w-16 h-16 rounded-full bg-indigo-500/10 dark:bg-indigo-400/10 flex items-center justify-center mb-4 text-indigo-600 dark:text-indigo-400">
                <Calculator className="w-8 h-8 animate-pulse" />
              </div>
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-2">
                {t("Ready to Visualize", "লিমিট হিসাব করতে প্রস্তুত")}
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-405 max-w-md leading-relaxed">
                {t(
                  "Select any classic calculus preset from the list, or enter your own custom function parameter settings above, and click the 'Calculate' button to analyze limits and view the interactive graphs.",
                  "বাম পাশ থেকে যেকোনো লিমিট উদাহরণ নির্বাচন করুন অথবা আপনার নিজস্ব সমীকরণ লিখুন, তারপর লিমিট বিশ্লেষণ এবং গ্রাফ দেখতে 'হিসাব করুন' বাটনে ক্লিক করুন।"
                )}
              </p>
            </div>
          ) : (
            <>
              {/* Main Calculation Output Panel */}
              <div className="bg-white/85 dark:bg-slate-900/85 backdrop-blur-md rounded-2xl p-6 border border-slate-200/50 dark:border-slate-800/50 shadow-xl space-y-6">
                
                {/* Header Formula Display */}
                <div className="text-center bg-slate-50/60 dark:bg-slate-950/40 rounded-2xl p-4 border border-slate-100 dark:border-slate-900/60">
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider mb-2">
                    {t("Limit Notation Representation", "লিমিট সমীকরণ")}
                  </p>
                  <div className="text-lg font-mono text-indigo-600 dark:text-indigo-400 font-bold overflow-x-auto py-1">
                    <MathRenderer
                      math={`\\lim_{${formatOperatorLaTexSubscript(operator, targetX)}} \\left( ${expression} \\right)`}
                      block
                    />
                  </div>
                </div>

                {/* Exact Answer Card (Forced horizontal row) */}
                <div className="grid grid-cols-3 gap-2 sm:gap-4">
                  
                  {/* LHL Column */}
                  <div className="bg-slate-50/50 dark:bg-slate-950/20 rounded-xl p-3 sm:p-4 border border-slate-100 dark:border-slate-850 text-center flex flex-col justify-between">
                    <span className="text-[8px] xs:text-[9px] sm:text-[10px] font-bold text-pink-500 dark:text-pink-400 uppercase tracking-wider sm:tracking-widest block mb-1">
                      {t("Left-Hand Limit (LHL)", "বামমুখী লিমিট (LHL)")}
                    </span>
                    <span className="text-xs xs:text-sm sm:text-base font-extrabold text-slate-800 dark:text-slate-100 font-mono">
                      {result.lhl === "Infinity" ? "∞" : result.lhl === "-Infinity" ? "-∞" : result.lhl}
                    </span>
                  </div>

                  {/* Final Limit Output */}
                  <div className="bg-gradient-to-tr from-indigo-500/15 to-pink-500/15 dark:from-indigo-400/10 dark:to-pink-500/10 rounded-xl p-3 sm:p-4 border border-indigo-500/20 dark:border-indigo-400/20 text-center flex flex-col justify-between">
                    <span className="text-[8px] xs:text-[9px] sm:text-[10px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider sm:tracking-widest block mb-1">
                      {t("Overall Limit", "সর্বশেষ লিমিট মান")}
                    </span>
                    <span className="text-sm xs:text-base sm:text-xl font-black text-indigo-700 dark:text-indigo-450 font-mono">
                      {result.evaluatedValue === "Infinity" ? "∞" : result.evaluatedValue === "-Infinity" ? "-∞" : result.evaluatedValue}
                    </span>
                  </div>

                  {/* RHL Column */}
                  <div className="bg-slate-50/50 dark:bg-slate-950/20 rounded-xl p-3 sm:p-4 border border-slate-100 dark:border-slate-850 text-center flex flex-col justify-between">
                    <span className="text-[8px] xs:text-[9px] sm:text-[10px] font-bold text-emerald-500 dark:text-emerald-400 uppercase tracking-wider sm:tracking-widest block mb-1">
                      {t("Right-Hand Limit (RHL)", "ডানমুখী লিমিট (RHL)")}
                    </span>
                    <span className="text-xs xs:text-sm sm:text-base font-extrabold text-slate-800 dark:text-slate-100 font-mono">
                      {result.rhl === "Infinity" ? "∞" : result.rhl === "-Infinity" ? "-∞" : result.rhl}
                    </span>
                  </div>

                </div>

                {/* DNE Alert if applicable */}
                {result.isDne && (
                  <div className="bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-xs rounded-xl p-4">
                    <span className="font-bold block mb-1">⚠️ {t("LIMIT DOES NOT EXIST", "লিমিটের অস্তিত্ব নেই")}</span>
                    {language === "bn" && result.dneReason
                      ? "বামমুখী লিমিট (LHL) এবং ডানমুখী লিমিট (RHL) একই মানে অভিসৃত হচ্ছে না।"
                      : result.dneReason}
                  </div>
                )}

              </div>

              {/* Graph Component */}
              <LimitGraph
                result={result}
                operator={operator}
                language={language}
              />

              {/* AI Explanation Component */}
              <ExplanationCard
                explanation={explanation}
                isLoading={isExplaining}
                language={language}
              />
            </>
          )}

        </div>
      </main>

      {/* Styled Footer matching the aesthetics and featuring creator's name SAIF */}
      <footer className="w-full mt-16 border-t border-slate-200/50 dark:border-slate-800/50 bg-white/40 dark:bg-slate-950/40 backdrop-blur-md py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/10 dark:bg-indigo-400/10 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-extrabold text-sm shadow-inner">
              S
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              {t("Designed & Crafted with Passion by", "ডিজাইন ও ডেভেলপমেন্টে -")}{" "}
              <span className="font-extrabold text-transparent bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 bg-clip-text">
                SAIF
              </span>
            </p>
          </div>
          <p className="text-[10px] sm:text-xs text-slate-400 dark:text-slate-500 font-mono">
            © {new Date().getFullYear()} Limit Visualizer • {t("Empowering Calculus Pedagogy", "ক্যালকুলাস শিক্ষা সহজীকরণ")}
          </p>
        </div>
      </footer>

    </div>
  );
}
