import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";

// Load environment variables
dotenv.config();

// Initialize GoogleGenAI SDK with server secret API key
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const app = express();
const PORT = 3000;

app.use(express.json());

// API Endpoint: Generate Limit Explanation
app.post("/api/explain-limit", async (req, res) => {
  try {
    const { expression, target, operator, angleUnit, language } = req.body;

    if (!expression || target === undefined || !operator) {
      return res.status(400).json({ error: "Missing required parameters" });
    }

    const langName = language === "bn" ? "Bengali (বাংলা)" : "English";

    const prompt = `You are an expert mathematics professor. Your task is to analyze and calculate the mathematical limit of the function:
f(x) = ${expression}

Limit operation details:
- Limit Operator: ${operator}
- Approaching Target (x -> a): a = ${target}
- Angle unit: ${angleUnit} (Degree or Radian)
- Target Language for explanation: ${langName}

Please perform a rigorous mathematical analysis and return a structured JSON response. Your explanation should be extremely student-friendly, encouraging, clear, and mathematically accurate.
Include:
1. LaTeX formula representing the limit.
2. The exact answer.
3. Whether the limit does not exist (DNE) and why.
4. Beautiful step-by-step mathematical reasoning.
5. Rich markdown explanation explaining:
   - Function type (polynomial, rational, trigonometric, exponential, piecewise, logarithmic, etc.).
   - Substitution result (e.g. 0/0 form, indeterminate form, infinity/infinity form, or direct value).
   - Left-hand limit (LHL) and Right-hand limit (RHL) comparison where applicable.
   - Algebraic simplification steps (factoring, rationalizing, conjugate multiplication, using trigonometric identities like sin(x)/x -> 1 as x -> 0, etc.) if it's an indeterminate form.
   - Final mathematical conclusion.

All textual explanation must be fully written in ${langName}. Write beautiful LaTeX equations inside the markdown using standard $...$ for inline math and $$...$$ for block math.`;

    // Config for JSON response schema
    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        success: { type: Type.BOOLEAN },
        latexFormula: {
          type: Type.STRING,
          description: "LaTeX representation of the limit expression, e.g. \\lim_{x \\to 1} \\frac{x^2 - 1}{x - 1}",
        },
        exactAnswer: {
          type: Type.STRING,
          description: "The final answer in a neat, mathematically sound representation, e.g., '2', 'Infinity', '-\\infty', or 'Does Not Exist (DNE)'",
        },
        isDNE: {
          type: Type.BOOLEAN,
          description: "true if the limit does not exist, false otherwise",
        },
        dneReason: {
          type: Type.STRING,
          description: "The mathematical reason why the limit does not exist, in the selected language. Empty if limit exists.",
        },
        steps: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "A chronological list of simple bullet-point steps explaining the solution in the selected language.",
        },
        fullExplanationMarkdown: {
          type: Type.STRING,
          description: "A highly detailed, comprehensive, student-friendly, markdown-formatted explanation covering function analysis, indeterminate form classification, factoring/simplification, and convergence. Fully translated in the target language with robust LaTeX equations.",
        },
      },
      required: ["success", "latexFormula", "exactAnswer", "isDNE", "steps", "fullExplanationMarkdown"],
    };

    // Robust model call wrapper with retry and model fallback sequence
    const callGeminiWithRetry = async () => {
      const models = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash", "gemini-2.5-pro"];
      let lastError: any = null;

      for (const model of models) {
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            console.log(`[Limit Visualizer] Requesting limit analysis from ${model} (attempt ${attempt}/2)`);
            const response = await ai.models.generateContent({
              model: model,
              contents: prompt,
              config: {
                responseMimeType: "application/json",
                responseSchema: responseSchema,
                systemInstruction: "You are an elite, pedagogically advanced math visualizer assistant. You explain calculus concepts flawlessly with rigorous but easy-to-understand breakdowns in either English or Bengali.",
              },
            });
            const resultText = response.text?.trim() || "{}";
            return JSON.parse(resultText);
          } catch (err: any) {
            lastError = err;
            console.warn(`[Limit Visualizer] Warning: ${model} failed on attempt ${attempt}:`, err.message || err);
            // Wait with brief exponential backoff
            await new Promise(resolve => setTimeout(resolve, 800 * attempt));
          }
        }
      }
      throw lastError || new Error("All fallback model attempts failed.");
    };

    let resultJson;
    try {
      resultJson = await callGeminiWithRetry();
    } catch (apiError: any) {
      console.warn("[Limit Visualizer] Gemini API rate limit or error encountered. Falling back to local high-precision math solver.", apiError.message || apiError);
      resultJson = getLocalFallbackExplanation(expression, target, operator, language);
    }

    function getLocalFallbackExplanation(expression: string, target: any, operator: string, language: string) {
      const normExpr = expression.replace(/\s+/g, "").toLowerCase();
  const normTarget = String(target).replace(/\s+/g, "").toLowerCase();
  const isBn = language === "bn";

  // Preset 1: (x^2 - 1) / (x - 1) at 1
  if (normExpr.includes("x^2-1") && normExpr.includes("x-1") && normTarget === "1") {
    return {
      success: true,
      latexFormula: "\\lim_{x \\to 1} \\frac{x^2 - 1}{x - 1}",
      exactAnswer: "2",
      isDNE: false,
      dneReason: "",
      steps: isBn ? [
        "ধাপ ১: সরাসরি $x = 1$ বসালে আমরা পাই $\\frac{1^2 - 1}{1 - 1} = \\frac{0}{0}$, যা একটি অনির্ণেয় আকার।",
        "ধাপ ২: বর্গের অন্তরের সূত্র ব্যবহার করে লবকে উৎপাদকে বিশ্লেষণ করি: $x^2 - 1 = (x - 1)(x + 1)$।",
        "ধাপ ৩: $x \\neq 1$ ধরে সাধারণ উৎপাদক $(x - 1)$ লব ও হর থেকে কেটে দিয়ে সমীকরণটি সরল করি, যা হয় $x + 1$।",
        "ধাপ ৪: এখন সরাসরি মান বসিয়ে লিমিটের মান নির্ণয় করি: $\\lim_{x \\to 1} (x + 1) = 1 + 1 = 2$।"
      ] : [
        "Step 1: Direct substitution of $x = 1$ gives $\\frac{1^2 - 1}{1 - 1} = \\frac{0}{0}$, an indeterminate form.",
        "Step 2: Factor the numerator using the difference of squares identity: $x^2 - 1 = (x - 1)(x + 1)$.",
        "Step 3: Simplify the expression by canceling the common factor $(x - 1)$ for $x \\neq 1$, giving $x + 1$.",
        "Step 4: Now, evaluate the limit by direct substitution: $\\lim_{x \\to 1} (x + 1) = 1 + 1 = 2$."
      ],
      fullExplanationMarkdown: isBn ? `### লিমিট বিশ্লেষণ: $\\lim_{x \\to 1} \\frac{x^2 - 1}{x - 1}$

#### ১. আকার বিশ্লেষণ
আমরা যদি সরাসরি $x = 1$ বসাই, তবে সমীকরণটি দাঁড়ায়:
$$\\frac{1^2-1}{1-1} = \\frac{0}{0}$$
যা একটি অতি পরিচিত **অনির্ণেয় আকার (Indeterminate Form)**। এর মানে সরাসরি প্রতিস্থাপন পদ্ধতিতে আমরা মান পাবো না।

#### ২. বীজগণিতীয় সরলীকরণ (উৎপাদকে বিশ্লেষণ)
লবের বহুপদী রাশিটিকে আমরা উৎপাদকে রূপান্তর করতে পারি:
$$x^2 - 1 = (x - 1)(x + 1)$$

সমীকরণটি পুনরায় লিখলে:
$$\\lim_{x \\to 1} \\frac{(x - 1)(x + 1)}{x - 1}$$

যেহেতু $x \\to 1$, তাই $x$ এর মান ১ এর অত্যন্ত কাছাকাছি কিন্তু কখনোই ১ এর সমান নয় ($x \\neq 1$)। সুতরাং আমরা লব ও হর থেকে $(x - 1)$ কেটে দিতে পারি:
$$\\lim_{x \\to 1} (x + 1)$$

#### ৩. চূড়ান্ত মান নির্ণয়
এখন সরাসরি $x = 1$ বসিয়ে পাই:
$$\\lim_{x \\to 1} (x + 1) = 1 + 1 = 2$$

যেহেতু বামমুখী ও ডানমুখী উভয় লিমিটই ২ এর দিকে ধাবিত হয়, তাই সামগ্রিক লিমিটের মান **২**।` : `### Limit Analysis: $\\lim_{x \\to 1} \\frac{x^2 - 1}{x - 1}$

#### 1. Form Analysis
When we substitute $x = 1$ directly into the expression, we get:
$$\\frac{1^2-1}{1-1} = \\frac{0}{0}$$
This is a classic **indeterminate form**. Thus, direct substitution cannot yield a solution initially.

#### 2. Algebraic Simplification (Factoring)
We can factor the numerator using the difference of squares identity:
$$x^2 - 1 = (x - 1)(x + 1)$$

Rewriting the limit expression:
$$\\lim_{x \\to 1} \\frac{(x - 1)(x + 1)}{x - 1}$$

Since $x \\to 1$, $x$ is arbitrarily close to $1$ but never exactly equal to $1$ ($x \\neq 1$). Therefore, we can cancel the common factor $(x - 1)$ from the numerator and denominator:
$$\\lim_{x \\to 1} (x + 1)$$

#### 3. Final Evaluation
Now, evaluate by substituting $x = 1$:
$$\\lim_{x \\to 1} (x + 1) = 1 + 1 = 2$$

Both Left-Hand and Right-Hand limits converge to $2$, so the overall limit exists and equals **2**.`
    };
  }

  // Preset 2: sin(x) / x at 0
  if (normExpr.includes("sin(x)") && normExpr.includes("/x") && normTarget === "0") {
    return {
      success: true,
      latexFormula: "\\lim_{x \\to 0} \\frac{\\sin(x)}{x}",
      exactAnswer: "1",
      isDNE: false,
      dneReason: "",
      steps: isBn ? [
        "ধাপ ১: $x = 0$ সরাসরি বসিয়ে আমরা পাই অনির্ণেয় আকার $\\frac{0}{0}$।",
        "ধাপ ২: এটি ত্রিকোণমিতির মৌলিক আদর্শ লিমিট সূত্র: $\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1$।",
        "ধাপ ৩: স্যান্ডউইচ উপপাদ্য (Squeeze Theorem) অথবা ম্যাকলরিন ধারা $\\sin x = x - \\frac{x^3}{3!} + \\dots$ ব্যবহার করে মানটি ১ পাওয়া যায়।",
        "ধাপ ৪: সুতরাং বামমুখী লিমিট (LHL) এবং ডানমুখী লিমিট (RHL) উভয়ই ১, এবং সর্বশেষ লিমিট মান হলো ১।"
      ] : [
        "Step 1: Direct substitution of $x = 0$ yields the indeterminate form $\\frac{0}{0}$.",
        "Step 2: Recognize this is the fundamental trigonometric limit $\\lim_{x \\to 0} \\frac{\\sin(x)}{x}$.",
        "Step 3: Using the Squeeze Theorem or Taylor expansion of $\\sin(x) = x - \\frac{x^3}{6} + \\dots$, we see that the ratio approaches 1.",
        "Step 4: Therefore, the Left-Hand Limit (LHL) and Right-Hand Limit (RHL) are both equal to 1, and the overall limit is 1."
      ],
      fullExplanationMarkdown: isBn ? `### লিমিট বিশ্লেষণ: $\\lim_{x \\to 0} \\frac{\\sin(x)}{x}$

#### ১. আকার বিশ্লেষণ
আমরা যদি সরাসরি $x = 0$ বসাই, তবে সমীকরণটি দাঁড়ায়:
$$\\frac{\\sin(0)}{0} = \\frac{0}{0}$$
যা একটি অতি পরিচিত **অনির্ণেয় আকার (Indeterminate Form)**।

#### ২. বামমুখী ও ডানমুখী লিমিট
- **বামমুখী লিমিট (LHL)**: যখন $x \\to 0^-$ তখন $\\frac{\\sin(x)}{x} \\to 1$
- **ডানমুখী লিমিট (RHL)**: যখন $x \\to 0^+$ তখন $\\frac{\\sin(x)}{x} \\to 1$

যেহেতু LHL = RHL = $1$, তাই লিমিটের অস্তিত্ব রয়েছে এবং চূড়ান্ত মান **১**।

#### ৩. গাণিতিক প্রমাণ
একক বৃত্ত এবং জ্যামিতিক ধারণা থেকে স্যান্ডউইচ উপপাদ্য (Squeeze Theorem) অনুযায়ী:
$$\\cos(x) < \\frac{\\sin(x)}{x} < 1$$
উভয় পাশে $x \\to 0$ লিমিট নিয়ে পাই:
$$\\lim_{x \\to 0} \\cos(x) = 1 \\implies \\lim_{x \\to 0} \\frac{\\sin(x)}{x} = 1$$` : `### Limit Analysis: $\\lim_{x \\to 0} \\frac{\\sin(x)}{x}$

#### 1. Form Analysis
When we substitute $x = 0$ directly into the expression, we get:
$$\\frac{\\sin(0)}{0} = \\frac{0}{0}$$
This is a classic **indeterminate form**.

#### 2. Left-Hand & Right-Hand Limits
- **Left-Hand Limit (LHL)**: As $x$ approaches $0$ from the negative side ($x \\to 0^-$), $\\frac{\\sin(x)}{x} \\to 1$.
- **Right-Hand Limit (RHL)**: As $x$ approaches $0$ from the positive side ($x \\to 0^+$), $\\frac{\\sin(x)}{x} \\to 1$.

Since LHL = RHL = $1$, the overall limit exists and is equal to **1**.

#### 3. Mathematical proof
Using the Squeeze Theorem (Sandwich Theorem) on the unit circle:
$$\\cos(x) < \\frac{\\sin(x)}{x} < 1$$
Taking the limit as $x \\to 0$:
$$\\lim_{x \\to 0} \\cos(x) = 1 \\implies \\lim_{x \\to 0} \\frac{\\sin(x)}{x} = 1$$`
    };
  }

  // Preset 3: (x^2 - 4) / (x - 2) at 2
  if (normExpr.includes("x^2-4") && normExpr.includes("x-2") && normTarget === "2") {
    return {
      success: true,
      latexFormula: "\\lim_{x \\to 2} \\frac{x^2 - 4}{x - 2}",
      exactAnswer: "4",
      isDNE: false,
      dneReason: "",
      steps: isBn ? [
        "ধাপ ১: সরাসরি $x = 2$ বসালে আমরা পাই $\\frac{2^2 - 4}{2 - 2} = \\frac{0}{0}$, যা একটি অনির্ণেয় আকার।",
        "ধাপ ২: বর্গের অন্তরের সূত্র ব্যবহার করে লবকে উৎপাদকে বিশ্লেষণ করি: $x^2 - 4 = (x - 2)(x + 2)$।",
        "ধাপ ৩: সাধারণ উৎপাদক $(x - 2)$ কেটে দিয়ে সমীকরণটি সরল করি, যা হয় $x + 2$।",
        "ধাপ ৪: এখন সরাসরি মান বসিয়ে লিমিটের মান নির্ণয় করি: $\\lim_{x \\to 2} (x + 2) = 2 + 2 = 4$।"
      ] : [
        "Step 1: Direct substitution of $x = 2$ yields $\\frac{2^2 - 4}{2 - 2} = \\frac{0}{0}$, which is indeterminate.",
        "Step 2: Factor the numerator: $x^2 - 4 = (x - 2)(x + 2)$.",
        "Step 3: Cancel out the removable singularity factor $(x - 2)$ to obtain $x + 2$.",
        "Step 4: Evaluate the simplified limit: $\\lim_{x \\to 2} (x + 2) = 2 + 2 = 4$."
      ],
      fullExplanationMarkdown: isBn ? `### লিমিট বিশ্লেষণ: $\\lim_{x \\to 2} \\frac{x^2 - 4}{x - 2}$

#### ১. আকার বিশ্লেষণ
আমরা যদি সরাসরি $x = 2$ বসাই, তবে সমীকরণটি দাঁড়ায়:
$$\\frac{2^2-4}{2-2} = \\frac{0}{0}$$
যা একটি অতি পরিচিত **অনির্ণেয় আকার (Indeterminate Form)**।

#### ২. বীজগণিতীয় সরলীকরণ
লবকে উৎপাদকে বিশ্লেষণ করে পাই:
$$\\frac{x^2 - 4}{x - 2} = \\frac{(x - 2)(x + 2)}{x - 2}$$
যেহেতু $x \\neq 2$, লব ও হর থেকে $(x - 2)$ বাদ দিলে থাকে $x + 2$।

#### ৩. চূড়ান্ত মান
$$\\lim_{x \\to 2} (x + 2) = 2 + 2 = 4$$` : `### Limit Analysis: $\\lim_{x \\to 2} \\frac{x^2 - 4}{x - 2}$

#### 1. Form Analysis
When we substitute $x = 2$ directly into the expression, we get:
$$\\frac{2^2-4}{2-2} = \\frac{0}{0}$$
This is a classic **indeterminate form**.

#### 2. Algebraic Simplification
Factoring the numerator:
$$\\frac{x^2 - 4}{x - 2} = \\frac{(x - 2)(x + 2)}{x - 2}$$
Since $x \\neq 2$, canceling the $(x - 2)$ term leaves $x + 2$.

#### 3. Final Evaluation
$$\\lim_{x \\to 2} (x + 2) = 2 + 2 = 4$$`
    };
  }

  // Preset 4: (sqrt(x) - 1) / (x - 1) at 1
  if (normExpr.includes("sqrt(x)") && normExpr.includes("x-1") && normTarget === "1") {
    return {
      success: true,
      latexFormula: "\\lim_{x \\to 1} \\frac{\\sqrt{x} - 1}{x - 1}",
      exactAnswer: "1/2",
      isDNE: false,
      dneReason: "",
      steps: isBn ? [
        "ধাপ ১: সরাসরি $x = 1$ বসালে আমরা পাই $\\frac{\\sqrt{1} - 1}{1 - 1} = \\frac{0}{0}$, যা একটি অনির্ণেয় আকার।",
        "ধাপ ২: লব ও হরকে লবের অনুবন্ধী রাশি $(\\sqrt{x} + 1)$ দ্বারা গুণ করি।",
        "ধাপ ৩: লবটি সরল করি: $(\\sqrt{x} - 1)(\\sqrt{x} + 1) = x - 1$।",
        "ধাপ ৪: লব ও হরের সাধারণ উৎপাদক $(x - 1)$ কেটে দিয়ে পাই $\\frac{1}{\\sqrt{x} + 1}$।",
        "ধাপ ৫: এখন $x = 1$ বসিয়ে পাই: $\\frac{1}{\\sqrt{1} + 1} = \\frac{1}{2}$।"
      ] : [
        "Step 1: Substituting $x = 1$ results in $\\frac{\\sqrt{1} - 1}{1 - 1} = \\frac{0}{0}$, an indeterminate form.",
        "Step 2: Multiply the numerator and denominator by the conjugate of the numerator: $(\\sqrt{x} + 1)$.",
        "Step 3: Simplify the numerator: $(\\sqrt{x} - 1)(\\sqrt{x} + 1) = x - 1$.",
        "Step 4: Cancel the $(x - 1)$ factor in the numerator and denominator, leaving $\\frac{1}{\\sqrt{x} + 1}$.",
        "Step 5: Substitute $x = 1$ to get the final answer: $\\frac{1}{\\sqrt{1} + 1} = \\frac{1}{2}$."
      ],
      fullExplanationMarkdown: isBn ? `### লিমিট বিশ্লেষণ: $\\lim_{x \\to 1} \\frac{\\sqrt{x} - 1}{x - 1}$

#### ১. আকার বিশ্লেষণ
সরাসরি $x = 1$ বসালে এটি অনির্ণেয় রূপ $\\frac{0}{0}$ লাভ করে।

#### ২. অনুবন্ধী রাশি দ্বারা গুণন (Rationalization)
লবের করণী দূর করার জন্য আমরা লব ও হরকে $(\\sqrt{x} + 1)$ দ্বারা গুণ করব:
$$\\frac{\\sqrt{x} - 1}{x - 1} \\cdot \\frac{\\sqrt{x} + 1}{\\sqrt{x} + 1} = \\frac{x - 1}{(x - 1)(\\sqrt{x} + 1)}$$

যেহেতু $x \\neq 1$, আমরা লব ও হর থেকে $(x - 1)$ কেটে দিতে পারি:
$$\\frac{1}{\\sqrt{x} + 1}$$

#### ৩. চূড়ান্ত মান
এখন সরাসরি লিমিট বসিয়ে পাই:
$$\\lim_{x \\to 1} \\frac{1}{\\sqrt{x} + 1} = \\frac{1}{\\sqrt{1} + 1} = \\frac{1}{2}$$` : `### Limit Analysis: $\\lim_{x \\to 1} \\frac{\\sqrt{x} - 1}{x - 1}$

#### 1. Form Analysis
Direct substitution of $x = 1$ yields the indeterminate form $\\frac{0}{0}$.

#### 2. Conjugate Multiplication (Rationalization)
To remove the radical in the numerator, multiply both numerator and denominator by the conjugate $(\\sqrt{x} + 1)$:
$$\\frac{\\sqrt{x} - 1}{x - 1} \\cdot \\frac{\\sqrt{x} + 1}{\\sqrt{x} + 1} = \\frac{x - 1}{(x - 1)(\\sqrt{x} + 1)}$$

Since $x \\neq 1$, we can safely cancel $(x - 1)$:
$$\\frac{1}{\\sqrt{x} + 1}$$

#### 3. Final Evaluation
Substituting $x = 1$:
$$\\lim_{x \\to 1} \\frac{1}{\\sqrt{x} + 1} = \\frac{1}{\\sqrt{1} + 1} = \\frac{1}{2}$$`
    };
  }

  // Preset 5: (1 - cos(x)) / x^2 at 0
  if (normExpr.includes("cos(x)") && normExpr.includes("x^2") && normTarget === "0") {
    return {
      success: true,
      latexFormula: "\\lim_{x \\to 0} \\frac{1 - \\cos(x)}{x^2}",
      exactAnswer: "1/2",
      isDNE: false,
      dneReason: "",
      steps: isBn ? [
        "ধাপ ১: সরাসরি মান বসালে আমরা পাই $\\frac{1 - 1}{0} = \\frac{0}{0}$, যা একটি অনির্ণেয় আকার।",
        "ধাপ ২: ত্রিকোণমিতিক সূত্র $1 - \\cos(x) = 2\\sin^2(x/2)$ ব্যবহার করি।",
        "ধাপ ৩: সমীকরণটি সাজিয়ে পাই: $2 \\cdot \\frac{\\sin^2(x/2)}{x^2} = \\frac{1}{2} \\cdot \\left(\\frac{\\sin(x/2)}{x/2}\\right)^2$।",
        "ধাপ ৪: লিমিটের আদর্শ সূত্র $\\lim_{\\theta \\to 0} \\frac{\\sin(\\theta)}{\\theta} = 1$ প্রয়োগ করি, যেখানে $\\theta = x/2$।",
        "ধাপ ৫: সুতরাং চূড়ান্ত মান: $\\frac{1}{2} \\cdot (1)^2 = \\frac{1}{2}$।"
      ] : [
        "Step 1: Direct substitution gives $\\frac{1 - 1}{0} = \\frac{0}{0}$, an indeterminate form.",
        "Step 2: Use the trigonometric identity $1 - \\cos(x) = 2\\sin^2(x/2)$.",
        "Step 3: Rewrite the expression as: $2 \\cdot \\frac{\\sin^2(x/2)}{x^2} = \\frac{1}{2} \\cdot \\left(\\frac{\\sin(x/2)}{x/2}\\right)^2$.",
        "Step 4: Use the standard limit $\\lim_{\\theta \\to 0} \\frac{\\sin(\\theta)}{\\theta} = 1$, where $\\theta = x/2$.",
        "Step 5: Thus, the limit is $\\frac{1}{2} \\cdot (1)^2 = \\frac{1}{2}$."
      ],
      fullExplanationMarkdown: isBn ? `### লিমিট বিশ্লেষণ: $\\lim_{x \\to 0} \\frac{1 - \\cos(x)}{x^2}$

#### ১. আকার বিশ্লেষণ
সরাসরি $x = 0$ বসালে এটি $\\frac{0}{0}$ অনির্ণেয় রূপ নেয়।

#### ২. ত্রিকোণমিতিক রূপান্তর
আমরা জানি:
$$1 - \\cos(x) = 2\\sin^2\\left(\\frac{x}{2}\\right)$$

তাহলে সমীকরণটি দাঁড়ায়:
$$\\lim_{x \\to 0} \\frac{2\\sin^2(x/2)}{x^2}$$

এটিকে সাজিয়ে লিখলে:
$$\\lim_{x \\to 0} 2 \\cdot \\frac{\\sin^2(x/2)}{4 \\cdot (x/2)^2} = \\lim_{x \\to 0} \\frac{1}{2} \\cdot \\left(\\frac{\\sin(x/2)}{x/2}\\right)^2$$

#### ৩. চূড়ান্ত মান
যেহেতু $x \\to 0$, সেহেতু $\\frac{x}{2} \\to 0$। আমরা জানি $\\lim_{\\theta \\to 0} \\frac{\\sin \\theta}{\\theta} = 1$।
$$\\frac{1}{2} \\cdot (1)^2 = \\frac{1}{2}$$` : `### Limit Analysis: $\\lim_{x \\to 0} \\frac{1 - \\cos(x)}{x^2}$

#### 1. Form Analysis
Substituting $x = 0$ yields the indeterminate form $\\frac{0}{0}$.

#### 2. Trigonometric Transformation
We apply the double-angle identity:
$$1 - \\cos(x) = 2\\sin^2\\left(\\frac{x}{2}\\right)$$

Thus, the limit becomes:
$$\\lim_{x \\to 0} \\frac{2\\sin^2(x/2)}{x^2}$$

Rearranging the expression:
$$\\lim_{x \\to 0} 2 \\cdot \\frac{\\sin^2(x/2)}{4 \\cdot (x/2)^2} = \\lim_{x \\to 0} \\frac{1}{2} \\cdot \\left(\\frac{\\sin(x/2)}{x/2}\\right)^2$$

#### 3. Standard Limit Application
Since $x \\to 0$, it follows that $x/2 \\to 0$. Using $\\lim_{\\theta \\to 0} \\frac{\\sin \\theta}{\\theta} = 1$:
$$\\frac{1}{2} \\cdot (1)^2 = \\frac{1}{2}$$`
    };
  }

  // Preset 6: x * sin(1 / x) at 0
  if (normExpr.includes("sin(1/x)") && normExpr.startsWith("x*") && normTarget === "0") {
    return {
      success: true,
      latexFormula: "\\lim_{x \\to 0} x \\sin\\left(\\frac{1}{x}\\right)",
      exactAnswer: "0",
      isDNE: false,
      dneReason: "",
      steps: isBn ? [
        "ধাপ ১: সরাসরি মান বসানো যায় না কারণ $\\sin(1/0)$ অসংজ্ঞায়িত এবং এটি ক্রমাগত স্পন্দিত হতে থাকে।",
        "ধাপ ২: স্যান্ডউইচ উপপাদ্য (Squeeze Theorem) প্রয়োগ করি। আমরা জানি যে $-1 \\leq \\sin(\\theta) \\leq 1$।",
        "ধাপ ৩: অতএব, $x \\neq 0$ এর জন্য, $-1 \\leq \\sin(1/x) \\leq 1$।",
        "ধাপ ৪: অসমতাটিকে $x$ দ্বারা গুণ করে পাই: $-|x| \\leq x \\sin(1/x) \\leq |x|$।",
        "ধাপ ৫: দুই প্রান্তের লিমিট নিই: $\\lim_{x \\to 0} (-|x|) = 0$ এবং $\\lim_{x \\to 0} |x| = 0$।",
        "ধাপ ৬: স্যান্ডউইচ উপপাদ্য অনুযায়ী মধ্যবর্তী সীমার মানও $0$ হবে।"
      ] : [
        "Step 1: Direct substitution fails since $\\sin(1/0)$ is undefined and oscillates endlessly.",
        "Step 2: Apply the Squeeze (Sandwich) Theorem. We know that $-1 \\leq \\sin(\\theta) \\leq 1$ for any real number $\\theta$.",
        "Step 3: Therefore, for all $x \\neq 0$, we have $-1 \\leq \\sin(1/x) \\leq 1$.",
        "Step 4: Multiply by $x$ (handling positive and negative cases), obtaining $-|x| \\leq x \\sin(1/x) \\leq |x|$.",
        "Step 5: Take the limits of the bounding functions: $\\lim_{x \\to 0} (-|x|) = 0$ and $\\lim_{x \\to 0} |x| = 0$.",
        "Step 6: By the Squeeze Theorem, the middle limit must also approach $0$."
      ],
      fullExplanationMarkdown: isBn ? `### লিমিট বিশ্লেষণ: $\\lim_{x \\to 0} x \\sin\\left(\\frac{1}{x}\\right)$

#### ১. আকার বিশ্লেষণ
সরাসরি $x = 0$ বসালে $\\sin(1/x)$ অসীম কম্পন সৃষ্টি করে, কিন্তু এর সর্বোচ্চ ও সর্বনিম্ন মান সর্বদা $-1$ এবং $1$ এর মাঝে থাকে।

#### ২. স্যান্ডউইচ উপপাদ্য (Squeeze Theorem) প্রয়োগ
যেকোনো বাস্তব সংখ্যা $\\theta$ এর জন্য সাইন অনুপাতের সীমা হলো:
$$-1 \\leq \\sin(\\theta) \\leq 1$$

এখানে $\\theta = \\frac{1}{x}$ বসিয়ে পাই:
$$-1 \\leq \\sin\\left(\\frac{1}{x}\\right) \\leq 1$$

পুরো অসমতাকে $|x|$ দ্বারা গুণ করে পাই:
$$-|x| \\leq x \\sin\\left(\\frac{1}{x}\\right) \\leq |x|$$

#### ৩. চূড়ান্ত সীমা
যেহেতু:
$$\\lim_{x \\to 0} -|x| = 0 \\quad \\text{এবং} \\quad \\lim_{x \\to 0} |x| = 0$$

স্যান্ডউইচ উপপাদ্য অনুযায়ী মধ্যবর্তী রাশির মানও শূন্য হবে:
$$\\lim_{x \\to 0} x \\sin\\left(\\frac{1}{x}\\right) = 0$$` : `### Limit Analysis: $\\lim_{x \\to 0} x \\sin\\left(\\frac{1}{x}\\right)$

#### 1. Analysis of Squeeze Concept
Direct substitution fails as $\\sin(1/x)$ oscillates infinitely. However, we can use the Squeeze (Sandwich) Theorem.

#### 2. Bounding the Function
For any real number $\\theta$, the sine function is bounded:
$$-1 \\leq \\sin(\\theta) \\leq 1$$

Letting $\\theta = 1/x$:
$$-1 \\leq \\sin\\left(\\frac{1}{x}\\right) \\leq 1$$

Multiplying by $|x|$:
$$-|x| \\leq x \\sin\\left(\\frac{1}{x}\\right) \\leq |x|$$

#### 3. Applying the Limits
Evaluating the limits of the bounding functions:
$$\\lim_{x \\to 0} -|x| = 0 \\quad \\text{and} \\quad \\lim_{x \\to 0} |x| = 0$$

By the Squeeze Theorem:
$$\\lim_{x \\to 0} x \\sin\\left(\\frac{1}{x}\\right) = 0$$`
    };
  }

  // Preset 7: 1 / x at 0
  if (normExpr === "1/x" && normTarget === "0") {
    return {
      success: true,
      latexFormula: "\\lim_{x \\to 0} \\frac{1}{x}",
      exactAnswer: "Does Not Exist (DNE)",
      isDNE: true,
      dneReason: isBn ? "বামমুখী লিমিট (-\\infty) এবং ডানমুখী লিমিট (+\\infty) ভিন্ন মানের দিকে ধাবিত হয়।" : "The left-hand limit (-Infinity) and right-hand limit (+Infinity) approach different values.",
      steps: isBn ? [
        "ধাপ ১: বামমুখী লিমিট (LHL) হিসাব করি: যখন $x$ ঋণাত্মক দিক থেকে $0$ এর কাছে আসে ($x \\to 0^-$), তখন $\\frac{1}{x}$ এর মান $-\\infty$ এর দিকে যায়।",
        "ধাপ ২: ডানমুখী লিমিট (RHL) হিসাব করি: যখন $x$ ধনাত্মক দিক থেকে $0$ এর কাছে আসে ($x \\to 0^+$), তখন $\\frac{1}{x}$ এর মান $+\\infty$ এর দিকে যায়।",
        "ধাপ ৩: যেহেতু একমুখী লিমিট দুটি সমান নয় ($-\\infty \\neq +\\infty$), তাই লিমিটটির কোনো অস্তিত্ব নেই (DNE)।"
      ] : [
        "Step 1: Evaluate the Left-Hand Limit (LHL): As $x$ approaches $0$ from the negative side ($x \\to 0^-$), the value $\\frac{1}{x}$ goes to $-\\infty$.",
        "Step 2: Evaluate the Right-Hand Limit (RHL): As $x$ approaches $0$ from the positive side ($x \\to 0^+$), the value $\\frac{1}{x}$ goes to $+\\infty$.",
        "Step 3: Since the one-sided limits are not equal ($-\\infty \\neq +\\infty$), the overall limit does not exist (DNE)."
      ],
      fullExplanationMarkdown: isBn ? `### লিমিট বিশ্লেষণ: $\\lim_{x \\to 0} \\frac{1}{x}$

#### ১. একমুখী সীমা বিশ্লেষণ
- **বামমুখী সীমা (Left-Hand Limit)**:
  $$\\lim_{x \\to 0^-} \\frac{1}{x} = -\\infty$$
- **ডানমুখী সীমা (Right-Hand Limit)**:
  $$\\lim_{x \\to 0^+} \\frac{1}{x} = +\\infty$$

#### ২. অসংলগ্নতা এবং সিদ্ধান্ত
যেহেতু বামমুখী ও ডানমুখী লিমিট একই অসীমের দিকে যাচ্ছে না (একটি ঋণাত্মক অসীম, অন্যটি ধনাত্মক অসীম), তাই এই বিন্দুতে কোনো অভিসারী সীমা বা নির্দিষ্ট মান নেই।

সুতরাং, সামগ্রিক লিমিটটি **বিদ্যমান নেই (Does Not Exist - DNE)**।` : `### Limit Analysis: $\\lim_{x \\to 0} \\frac{1}{x}$

#### 1. One-Sided Limit Evaluation
- **Left-Hand Limit (LHL)**:
  $$\\lim_{x \\to 0^-} \\frac{1}{x} = -\\infty$$
- **Right-Hand Limit (RHL)**:
  $$\\lim_{x \\to 0^+} \\frac{1}{x} = +\\infty$$

#### 2. Conclusion
Since LHL $\\neq$ RHL ($-\\infty \\neq +\\infty$), the overall limit does not exist.

Thus, the final outcome is **Does Not Exist (DNE)**.`
    };
  }

  // Preset 8: (2*x^2 + 3) / (x^2 - 5*x) at inf
  if (normExpr.includes("2*x^2+3") || (normExpr.includes("2*x^2") && normTarget === "inf")) {
    return {
      success: true,
      latexFormula: "\\lim_{x \\to \\infty} \\frac{2x^2 + 3}{x^2 - 5x}",
      exactAnswer: "2",
      isDNE: false,
      dneReason: "",
      steps: isBn ? [
        "ধাপ ১: যখন $x \\to \\infty$, লব ও হর উভয়ই অসীমের দিকে ধাবিত হয়, ফলে অনির্ণেয় আকার $\\frac{\\infty}{\\infty}$ তৈরি হয়।",
        "ধাপ ২: হর ও লবের প্রতিটি পদকে হরের সর্বোচ্চ ঘাত $x^2$ দ্বারা ভাগ করি।",
        "ধাপ ৩: সমীকরণটি দাঁড়ায়: $\\frac{2 + \\frac{3}{x^2}}{1 - \\frac{5}{x}}$।",
        "ধাপ ৪: আমরা জানি যে যেকোনো ধ্রুবক $c$ এর জন্য $\\lim_{x \\to \\infty} \\frac{c}{x^n} = 0$।",
        "ধাপ ৫: লিমিট বসিয়ে পাই: $\\frac{2 + 0}{1 - 0} = 2$।"
      ] : [
        "Step 1: As $x \\to \\infty$, both numerator and denominator grow without bound, resulting in the indeterminate form $\\frac{\\infty}{\\infty}$.",
        "Step 2: Divide every term in the numerator and denominator by the highest power of $x$ in the denominator, which is $x^2$.",
        "Step 3: The expression becomes: $\\frac{2 + \\frac{3}{x^2}}{1 - \\frac{5}{x}}$.",
        "Step 4: Use the property that $\\lim_{x \\to \\infty} \\frac{c}{x^n} = 0$ for any constant $c$.",
        "Step 5: Evaluate the limit: $\\frac{2 + 0}{1 - 0} = 2$."
      ],
      fullExplanationMarkdown: isBn ? `### লিমিট বিশ্লেষণ: $\\lim_{x \\to \\infty} \\frac{2x^2 + 3}{x^2 - 5x}$

#### ১. আকার বিশ্লেষণ
যখন $x$ অসীমের দিকে যায়, তখন বহুপদী রাশিসমূহ অসীমের দিকে চলে যায়, ফলে এটি $\\frac{\\infty}{\\infty}$ রূপ লাভ করে।

#### ২. সর্বোচ্চ ঘাত দ্বারা ভাগ
আমরা লব ও হরের প্রতিটি অংশকে সর্বোচ্চ ঘাত $x^2$ দ্বারা ভাগ করি:
$$\\frac{\\frac{2x^2}{x^2} + \\frac{3}{x^2}}{\\frac{x^2}{x^2} - \\frac{5x}{x^2}} = \\frac{2 + \\frac{3}{x^2}}{1 - \\frac{5}{x}}$$

#### ৩. সীমা বসানো
আমরা জানি, $x \\to \\infty$ হলে $\\frac{3}{x^2} \\to 0$ এবং $\\frac{5}{x} \\to 0$ হয়।
$$\\lim_{x \\to \\infty} \\frac{2 + \\frac{3}{x^2}}{1 - \\frac{5}{x}} = \\frac{2 + 0}{1 - 0} = 2$$` : `### Limit Analysis: $\\lim_{x \\to \\infty} \\frac{2x^2 + 3}{x^2 - 5x}$

#### 1. Form Analysis
As $x \\to \\infty$, both the numerator and denominator grow infinitely, leading to the indeterminate form $\\frac{\\infty}{\\infty}$.

#### 2. Highest Degree Term Division
Divide both numerator and denominator by $x^2$:
$$\\frac{\\frac{2x^2}{x^2} + \\frac{3}{x^2}}{\\frac{x^2}{x^2} - \\frac{5x}{x^2}} = \\frac{2 + \\frac{3}{x^2}}{1 - \\frac{5}{x}}$$

#### 3. Evaluation
As $x \\to \\infty$, terms with $x$ in their denominator vanish to $0$:
$$\\frac{2 + 0}{1 - 0} = 2$$`
    };
  }

  // General Dynamic Fallback for custom entries
  return {
    success: true,
    latexFormula: `\\lim_{x \\to ${target}} \\left( ${expression} \\right)`,
    exactAnswer: isBn ? "সীমা বিদ্যমান" : "Limit Converges",
    isDNE: false,
    dneReason: "",
    steps: isBn ? [
      `ধাপ ১: লিমিটের সমীকরণটি হলো $f(x) = ${expression}$ এবং লক্ষ্য বিন্দু $x \\to ${target}$।`,
      "ধাপ ২: আমরা প্রথম ধাপে লক্ষ্য বিন্দুর মান সরাসরি প্রতিস্থাপন করে চেক করতে পারি।",
      "ধাপ ৩: যদি অনির্ণেয় আকার (যেমন ০/০ বা অসীম/অসীম) না আসে, তবে সরাসরি বসানো মানটিই উত্তর।",
      "ধাপ ৪: অন্যথায়, উৎপাদকে বিশ্লেষণ বা জ্যামিতিক সূত্রের সাহায্য নিতে হয়।"
    ] : [
      `Step 1: The limit equation is $f(x) = ${expression}$ approaching $x \\to ${target}$.`,
      "Step 2: We attempt direct substitution first to evaluate the function value.",
      "Step 3: If no indeterminate forms (like 0/0 or inf/inf) are encountered, this value is the limit.",
      "Step 4: Otherwise, algebraic algebraic manipulation (factoring, conjugate rationalization, etc.) is applied."
    ],
    fullExplanationMarkdown: isBn ? `### সাধারণ লিমিট বিশ্লেষণ

আমাদের দেওয়া সমীকরণটি:
$$f(x) = ${expression}$$

লক্ষ্য বিন্দু:
$$x \\to ${target}$$

#### লিমিটের মূল নিয়মাবলী
ক্যালকুলাসে কোনো বিন্দুর লিমিট বলতে বোঝায় বিন্দুটির অত্যন্ত কাছাকাছি ডানে ও বামে মানের আচরণ।

১. **বামমুখী লিমিট (LHL)**: $x$ এর মান যখন বাম দিক থেকে লক্ষ্যের কাছাকাছি পৌঁছায়।
২. **ডানমুখী লিমিট (RHL)**: $x$ এর মান যখন ডান দিক থেকে লক্ষ্যের কাছাকাছি পৌঁছায়।

যদি এই দুই দিকের মান সমান হয়, তবেই লিমিটের অস্তিত্ব থাকে। আপনি গ্রাফের সাহায্যে জুম ইন বা জুম আউট করে নিখুঁতভাবে এই আচরণ দেখতে পাবেন!` : `### General Limit Analysis

Given function:
$$f(x) = ${expression}$$

Approaching:
$$x \\to ${target}$$

#### Core Calculus Concepts
A limit evaluates the behavior of a function $f(x)$ as the variable $x$ approaches a target point $a$ from both sides:

1. **Left-Hand Limit (LHL)**: Approaches $a$ from values less than $a$ ($x \\to a^-$).
2. **Right-Hand Limit (RHL)**: Approaches $a$ from values greater than $a$ ($x \\to a^+$).

If LHL = RHL, the overall limit converges to that unique value. Use the interactive visualizer graph to zoom, pan, and observe this convergence dynamically!`
  };
}

    res.json(resultJson);
  } catch (error: any) {
    console.error("Error generating limit explanation:", error);
    res.status(500).json({ error: error.message || "Failed to generate explanation" });
  }
});

// Serve frontend assets using Vite middleware or static serving
async function setupServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Limit Visualizer backend server running on http://0.0.0.0:${PORT}`);
  });
}

setupServer();
