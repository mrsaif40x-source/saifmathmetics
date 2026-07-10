import { useEffect, useRef, useState } from "react";
import { LimitResult, LimitOperator } from "../types";
import { Play, Pause, RotateCcw, Maximize2, Minimize2 } from "lucide-react";

interface LimitGraphProps {
  result: LimitResult;
  operator: LimitOperator;
  language: "en" | "bn";
}

export default function LimitGraph({ result, operator, language }: LimitGraphProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const plotId = "plotly-limit-visualizer-graph";
  const [animationProgress, setAnimationProgress] = useState(1); // 1 to 0 (approaching limit)
  const [isPlaying, setIsPlaying] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const animationRef = useRef<number | null>(null);

  const t = (en: string, bn: string) => (language === "bn" ? bn : en);

  // Evaluate single point on the parsed expression
  const evalSingle = (x: number): number | null => {
    // We can evaluate directly from our compiled points or do a direct trace look-up
    if (!result.points || result.points.length === 0) return null;
    
    // Find closest x in points
    let closestPoint = result.points[0];
    let minDist = Math.abs(result.points[0].x - x);
    
    for (const p of result.points) {
      const d = Math.abs(p.x - x);
      if (d < minDist) {
        minDist = d;
        closestPoint = p;
      }
    }
    
    // If the closest point is reasonably close, return its y
    if (minDist < 0.2) {
      return closestPoint.y;
    }
    return null;
  };

  // Build Plotly layout & traces
  const renderGraph = () => {
    const Plotly = (window as any).Plotly;
    if (!Plotly || !containerRef.current) return;

    const { points, targetVal, evaluatedValue, exactPoint } = result;
    const isFiniteTarget = isFinite(targetVal);

    // Limit value helper
    const parsedLimitVal = parseFloat(evaluatedValue);
    const hasNumericLimit = !isNaN(parsedLimitVal);

    const traces: any[] = [];

    // 1. Core function plot
    if (points && points.length > 0) {
      // Sort points by x for smooth continuous line plotting
      const sortedPoints = [...points].sort((a, b) => a.x - b.x);
      
      traces.push({
        x: sortedPoints.map(p => p.x),
        y: sortedPoints.map(p => p.y),
        mode: "lines",
        name: "f(x)",
        line: {
          color: "rgb(99, 102, 241)", // Indigo-500
          width: 3.5,
          shape: "spline",
        },
        hoverinfo: "x+y",
      });
    }

    // 2. Add Left-Hand and Right-Hand animated sliding nodes
    const eps = animationProgress; // sliding from epsilon=1 to epsilon=0
    
    const showLeftAnim = operator === "lim x->a" || operator === "x->a-";
    const showRightAnim = operator === "lim x->a" || operator === "x->a+";

    if (isFiniteTarget && hasNumericLimit) {
      // Left Approach Sliding Dot
      if (showLeftAnim) {
        const leftX = targetVal - eps;
        const leftY = evalSingle(leftX);
        if (leftY !== null) {
          traces.push({
            x: [leftX],
            y: [leftY],
            mode: "markers+text",
            name: t("Left approach", "বাম দিক থেকে অগ্রসর"),
            marker: {
              color: "rgb(236, 72, 153)", // Pink-500
              size: 14,
              symbol: "circle",
              line: { color: "#ffffff", width: 2 },
            },
            text: [t("LHL Approach", "LHL approach")],
            textposition: "top left",
            hoverinfo: "x+y",
          });
        }
      }

      // Right Approach Sliding Dot
      if (showRightAnim) {
        const rightX = targetVal + eps;
        const rightY = evalSingle(rightX);
        if (rightY !== null) {
          traces.push({
            x: [rightX],
            y: [rightY],
            mode: "markers+text",
            name: t("Right approach", "ডান দিক থেকে অগ্রসর"),
            marker: {
              color: "rgb(16, 185, 129)", // Emerald-500
              size: 14,
              symbol: "circle",
              line: { color: "#ffffff", width: 2 },
            },
            text: [t("RHL Approach", "RHL approach")],
            textposition: "top right",
            hoverinfo: "x+y",
          });
        }
      }
    }

    // 3. Highlight Approaching Target Point (Limit Point)
    if (isFiniteTarget && hasNumericLimit) {
      const isContinuous = exactPoint && exactPoint.y !== null && Math.abs(exactPoint.y - parsedLimitVal) < 1e-3;

      traces.push({
        x: [targetVal],
        y: [parsedLimitVal],
        mode: "markers",
        name: t("Limit Point", "লিমিট বিন্দু"),
        marker: {
          color: isContinuous ? "rgb(99, 102, 241)" : "#ffffff", // Solid if continuous, open if removable singularity
          size: 12,
          line: {
            color: "rgb(239, 68, 68)", // Red-500 border for high contrast
            width: 3,
          },
        },
        hoverinfo: "x+y",
      });
    }

    // Determine viewport ranges
    let xRange = [-5, 5];
    let yRange = [-5, 5];

    if (isFiniteTarget) {
      xRange = [targetVal - 3, targetVal + 3];
      // Collect y points near target to center the graph beautifully
      const localYs = points
        .filter(p => Math.abs(p.x - targetVal) < 3)
        .map(p => p.y)
        .filter(y => y !== null && isFinite(y));
      
      if (localYs.length > 0) {
        const minY = Math.min(...localYs);
        const maxY = Math.max(...localYs);
        const yPadding = Math.max(1, (maxY - minY) * 0.25);
        yRange = [minY - yPadding, maxY + yPadding];
      }
    } else {
      // Infinite target
      xRange = [-10, 10];
      const allYs = points.map(p => p.y).filter(y => y !== null && isFinite(y));
      if (allYs.length > 0) {
        const minY = Math.min(...allYs);
        const maxY = Math.max(...allYs);
        const yPadding = Math.max(1, (maxY - minY) * 0.15);
        yRange = [minY - yPadding, maxY + yPadding];
      }
    }

    // Handle standard clamping to avoid crazy rendering
    if (yRange[0] < -50) yRange[0] = -50;
    if (yRange[1] > 50) yRange[1] = 50;

    const customHeight = isFullscreen
      ? Math.max(300, (containerRef.current?.clientHeight || window.innerHeight - 240))
      : 400;

    const layout = {
      dragmode: "pan" as const, // Prevents selection box zooming on drag or touch
      autosize: true,
      height: customHeight,
      margin: { l: 40, r: 20, t: 30, b: 40 },
      showlegend: true,
      legend: {
        orientation: "h",
        yanchor: "bottom",
        y: 1.02,
        xanchor: "right",
        x: 1,
      },
      paper_bgcolor: "rgba(0,0,0,0)",
      plot_bgcolor: "rgba(0,0,0,0)",
      xaxis: {
        range: xRange,
        gridcolor: "rgba(148, 163, 184, 0.15)", // Slate light grid
        zerolinecolor: "rgba(148, 163, 184, 0.4)",
        title: {
          text: "x",
          font: { color: "rgba(148, 163, 184, 0.8)", size: 14 },
        },
        tickfont: { color: "rgba(148, 163, 184, 0.8)" },
      },
      yaxis: {
        range: yRange,
        gridcolor: "rgba(148, 163, 184, 0.15)",
        zerolinecolor: "rgba(148, 163, 184, 0.4)",
        title: {
          text: "f(x)",
          font: { color: "rgba(148, 163, 184, 0.8)", size: 14 },
        },
        tickfont: { color: "rgba(148, 163, 184, 0.8)" },
      },
      hovermode: "closest" as const,
    };

    Plotly.react(plotId, traces, layout, {
      responsive: true,
      displayModeBar: true,
      scrollZoom: true, // Enabled for pinch-to-zoom & mousewheel zoom
      modeBarButtonsToRemove: ["lasso2d", "select2d", "toImage"], // Removes screenshots, keeps zoom options
    });
  };

  // Re-run plotting on data, fullscreen or animation state changes
  useEffect(() => {
    renderGraph();
  }, [result, operator, language, animationProgress, isFullscreen]);

  // Handle body scroll locking and automatic resizing on fullscreen state change
  useEffect(() => {
    if (isFullscreen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }

    const timer = setTimeout(() => {
      const Plotly = (window as any).Plotly;
      if (Plotly) {
        Plotly.Plots.resize(plotId);
      }
    }, 150);

    return () => {
      document.body.style.overflow = "";
      clearTimeout(timer);
    };
  }, [isFullscreen]);

  // Handle auto-resizing
  useEffect(() => {
    const resizeObserver = new ResizeObserver(() => {
      const Plotly = (window as any).Plotly;
      if (Plotly) {
        Plotly.Plots.resize(plotId);
      }
    });

    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      resizeObserver.disconnect();
    };
  }, []);

  // Animation logic
  useEffect(() => {
    if (isPlaying) {
      const tick = () => {
        setAnimationProgress(prev => {
          if (prev <= 0.005) {
            return 1.0; // Loop back
          }
          return prev - 0.015; // Speed of approach
        });
        animationRef.current = requestAnimationFrame(tick);
      };
      animationRef.current = requestAnimationFrame(tick);
    } else {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    }

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [isPlaying]);

  return (
    <div className={isFullscreen 
      ? "fixed inset-0 z-[9999] bg-slate-950/98 backdrop-blur-md p-4 sm:p-6 flex flex-col justify-between" 
      : "bg-white/85 dark:bg-slate-900/85 backdrop-blur-md rounded-2xl p-6 border border-slate-200/50 dark:border-slate-800/50 shadow-xl transition-all"
    }>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-3">
        <div>
          <h3 className={`text-lg font-semibold ${isFullscreen ? "text-white" : "text-slate-800 dark:text-slate-100"}`}>
            {t("Interactive Visualizer Graph", "ইন্টারেক্টিভ ভিজ্যুয়ালাইজার গ্রাফ")} {isFullscreen && `(${t("Fullscreen Mode", "ফুল স্ক্রিন ভিউ")})`}
          </h3>
          <p className={`text-xs ${isFullscreen ? "text-slate-400" : "text-slate-500 dark:text-slate-400"}`}>
            {t("Pinch to zoom. Drag to pan. Drag axes to scale.", "আঙ্গুল দিয়ে জুম করতে পারবেন। প্যান ও স্কেল করতে ড্র্যাগ করুন।")}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsPlaying(!isPlaying)}
            id="play-approach-animation-btn"
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg font-medium text-xs shadow-md transition-all ${
              isPlaying
                ? "bg-amber-500 hover:bg-amber-600 text-white"
                : "bg-indigo-600 hover:bg-indigo-700 text-white"
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                {t("Pause Animation", "অ্যানিমেশন থামান")}
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                {t("Play Approach", "অ্যানিমেশন শুরু করুন")}
              </>
            )}
          </button>
          
          <button
            onClick={() => {
              setIsPlaying(false);
              setAnimationProgress(1.0);
            }}
            id="reset-approach-animation-btn"
            className="flex items-center justify-center p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
            title={t("Reset animation", "রিসেট করুন")}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            id="toggle-fullscreen-graph-btn"
            className="flex items-center justify-center p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
            title={isFullscreen ? t("Exit Fullscreen", "ফুল স্ক্রিন বন্ধ করুন") : t("Enter Fullscreen", "ফুল স্ক্রিন ভিউ")}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      <div ref={containerRef} className={`w-full relative rounded-xl overflow-hidden ${
        isFullscreen 
          ? "flex-1 my-2 bg-slate-950/60 border border-slate-800/80" 
          : "bg-slate-50/50 dark:bg-slate-950/40 border border-slate-100 dark:border-slate-900"
      }`}>
        <div id={plotId} className="w-full" style={{ height: isFullscreen ? "100%" : "400px" }} />
      </div>

      {isFinite(result.targetVal) && (
        <div className={`mt-4 grid grid-cols-2 gap-4 text-center text-xs pt-3 border-t ${
          isFullscreen 
            ? "text-slate-400 border-slate-800/80" 
            : "text-slate-500 dark:text-slate-400 border-slate-100 dark:border-slate-800/80"
        }`}>
          <div>
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-pink-500 mr-2" />
            {t("Left approach delta:", "বাম দিক থেকে দূরত্ব:")}{" "}
            <span className={`font-mono font-bold ${isFullscreen ? "text-slate-200" : "text-slate-700 dark:text-slate-200"}`}>
              {(animationProgress).toFixed(4)}
            </span>
          </div>
          <div>
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500 mr-2" />
            {t("Right approach delta:", "ডান দিক থেকে দূরত্ব:")}{" "}
            <span className={`font-mono font-bold ${isFullscreen ? "text-slate-200" : "text-slate-700 dark:text-slate-200"}`}>
              {(animationProgress).toFixed(4)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
