import React, { useState } from "react";
import MathRenderer from "./MathRenderer";
import { ExplanationResponse } from "../types";
import { Sparkles, HelpCircle, ChevronDown, ChevronUp } from "lucide-react";

interface ExplanationCardProps {
  explanation: ExplanationResponse | null;
  isLoading: boolean;
  language: "en" | "bn";
}

export default function ExplanationCard({ explanation, isLoading, language }: ExplanationCardProps) {
  const [isOpen, setIsOpen] = useState(true);

  const t = (en: string, bn: string) => (language === "bn" ? bn : en);

  if (isLoading) {
    return (
      <div className="bg-white/85 dark:bg-slate-900/85 backdrop-blur-md rounded-2xl p-6 border border-slate-200/50 dark:border-slate-800/50 shadow-xl animate-pulse">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-6 h-6 rounded-full bg-indigo-200 dark:bg-indigo-900" />
          <div className="h-5 w-48 bg-slate-200 dark:bg-slate-800 rounded" />
        </div>
        <div className="space-y-3">
          <div className="h-4 w-full bg-slate-200 dark:bg-slate-800 rounded" />
          <div className="h-4 w-5/6 bg-slate-200 dark:bg-slate-800 rounded" />
          <div className="h-4 w-4/6 bg-slate-200 dark:bg-slate-800 rounded" />
        </div>
      </div>
    );
  }

  if (!explanation) {
    return (
      <div className="bg-slate-50/50 dark:bg-slate-950/20 rounded-2xl p-6 border border-dashed border-slate-300 dark:border-slate-800 text-center py-12">
        <HelpCircle className="w-12 h-12 text-slate-400 mx-auto mb-3" />
        <p className="text-slate-600 dark:text-slate-400 text-sm">
          {t(
            "Calculate a limit to generate a detailed, AI-powered pedagogical explanation.",
            "বিস্তারিত গাণিতিক ব্যাখ্যা ও সমাধান দেখতে উপরে একটি লিমিট হিসাব করুন।"
          )}
        </p>
      </div>
    );
  }

  // A helper function to parse markdown lines and convert LaTeX math parts dynamically
  const renderFormattedMarkdown = (markdown: string) => {
    if (!markdown) return null;

    const lines = markdown.split("\n");
    let inList = false;
    const listItems: React.ReactNode[] = [];
    const elements: React.ReactNode[] = [];

    const flushList = (key: number) => {
      if (listItems.length > 0) {
        elements.push(
          <ul key={`list-${key}`} className="list-disc list-inside space-y-1 ml-4 mb-4 text-slate-700 dark:text-slate-300 text-sm">
            {[...listItems]}
          </ul>
        );
        listItems.length = 0;
      }
      inList = false;
    };

    lines.forEach((line, index) => {
      const trimmed = line.trim();

      // Handle blank lines
      if (trimmed === "") {
        flushList(index);
        return;
      }

      // Handle block math
      if (trimmed.startsWith("$$") && trimmed.endsWith("$$")) {
        flushList(index);
        const mathContent = trimmed.substring(2, trimmed.length - 2).trim();
        elements.push(
          <div key={`block-math-${index}`} className="my-4 bg-slate-50 dark:bg-slate-950/50 rounded-xl p-3 border border-slate-100 dark:border-slate-900/60 overflow-x-auto text-center">
            <MathRenderer math={mathContent} block />
          </div>
        );
        return;
      }

      // Handle headers
      if (trimmed.startsWith("### ")) {
        flushList(index);
        elements.push(
          <h4 key={`h3-${index}`} className="text-base font-bold text-slate-800 dark:text-slate-200 mt-5 mb-2 flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800/60 pb-1">
            {renderInlineMathAndText(trimmed.replace("### ", ""))}
          </h4>
        );
        return;
      }

      if (trimmed.startsWith("## ")) {
        flushList(index);
        elements.push(
          <h3 key={`h2-${index}`} className="text-lg font-bold text-slate-800 dark:text-slate-100 mt-6 mb-3 border-b border-slate-200 dark:border-slate-800 pb-1.5">
            {renderInlineMathAndText(trimmed.replace("## ", ""))}
          </h3>
        );
        return;
      }

      if (trimmed.startsWith("# ")) {
        flushList(index);
        elements.push(
          <h2 key={`h1-${index}`} className="text-xl font-bold text-slate-900 dark:text-slate-50 mt-7 mb-4">
            {renderInlineMathAndText(trimmed.replace("# ", ""))}
          </h2>
        );
        return;
      }

      // Handle list items
      if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
        inList = true;
        const cleanContent = trimmed.replace(/^[-*]\s+/, "");
        listItems.push(
          <li key={`li-${index}`} className="leading-relaxed py-0.5">
            {renderInlineMathAndText(cleanContent)}
          </li>
        );
        return;
      }

      // Default paragraph line
      flushList(index);
      elements.push(
        <p key={`p-${index}`} className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed mb-3">
          {renderInlineMathAndText(trimmed)}
        </p>
      );
    });

    // Flush any trailing list items
    flushList(lines.length);

    return elements;
  };

  // Helper to split text by '$' and alternate between plain text and LaTeX Math
  const renderInlineMathAndText = (text: string) => {
    // Also handle bold representation "**word**" safely
    const parseBold = (str: string) => {
      const parts = str.split("**");
      return parts.map((part, i) => (i % 2 === 1 ? <strong key={`b-${i}`} className="font-semibold text-slate-950 dark:text-slate-50">{part}</strong> : part));
    };

    if (!text.includes("$")) {
      return parseBold(text);
    }

    const parts = text.split("$");
    return parts.map((part, i) => {
      if (i % 2 === 1) {
        // Render math part
        return <span key={`inline-math-${i}`}><MathRenderer math={part} /></span>;
      } else {
        // Plain text part
        return <span key={`plain-${i}`}>{parseBold(part)}</span>;
      }
    });
  };

  return (
    <div className="bg-white/85 dark:bg-slate-900/85 backdrop-blur-md rounded-2xl border border-slate-200/50 dark:border-slate-800/50 shadow-xl overflow-hidden transition-all">
      <div
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-between p-6 cursor-pointer hover:bg-slate-50/55 dark:hover:bg-slate-850/20 transition-all select-none"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex items-center justify-center w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-500 to-violet-500 text-white shadow-lg shadow-indigo-500/20 animate-pulse">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              {t("Step-by-Step AI Explanation", "ধাপ-বাই-ধাপ এআই (AI) ব্যাখ্যা")}
            </h3>
            <p className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">
              Powered by Gemini 3.5 Flash
            </p>
          </div>
        </div>

        <button className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200">
          {isOpen ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
        </button>
      </div>

      {isOpen && (
        <div className="px-6 pb-6 pt-2 border-t border-slate-100 dark:border-slate-800/50 max-h-[800px] overflow-y-auto custom-scrollbar">
          {explanation.steps && explanation.steps.length > 0 && (
            <div className="mb-6">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-3">
                {t("Solution Summary Steps", "সংক্ষিপ্ত সমাধান ধাপসমূহ")}
              </h4>
              <div className="space-y-2.5">
                {explanation.steps.map((step, idx) => (
                  <div key={idx} className="flex gap-3 items-start bg-slate-50/45 dark:bg-slate-950/20 p-3 rounded-xl border border-slate-100/60 dark:border-slate-850/50">
                    <span className="flex items-center justify-center w-5 h-5 text-[10px] font-mono font-bold bg-indigo-50 dark:bg-indigo-950/85 text-indigo-600 dark:text-indigo-400 rounded-md border border-indigo-100 dark:border-indigo-900/60 shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <p className="text-xs text-slate-700 dark:text-slate-300">
                      {renderInlineMathAndText(step)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800/50">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-4">
              {t("Detailed Pedagogical Explanation", "বিস্তারিত গাণিতিক বিশ্লেষণ")}
            </h4>
            <div className="prose prose-slate dark:prose-invert max-w-none">
              {renderFormattedMarkdown(explanation.fullExplanationMarkdown)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
