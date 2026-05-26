"use client";

import { useState, useEffect, useRef } from "react";
import Editor, { useMonaco } from "@monaco-editor/react";
import { Play, Layers, Bug, Terminal, Share2, Users } from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import ASTViewer from "@/components/ASTViewer";
import { io } from "socket.io-client";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const socket = io("http://localhost:3001");

export default function Home() {
  const monaco = useMonaco();
  const [code, setCode] = useState<string>('int x = 10;\nstring msg = "hello compiler";\n\nif (x > 5) {\n  print(x);\n}\n');
  const [isCompiling, setIsCompiling] = useState(false);
  const [result, setResult] = useState<any>(null);
  const editorRef = useRef<any>(null);
  const [activeTab, setActiveTab] = useState<"phases"|"ast"|"ir"|"debugger">("phases");
  const [debugStep, setDebugStep] = useState(0);
  
  const [roomId, setRoomId] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);
  const codeChangeFromSocket = useRef(false);

  useEffect(() => {
    // Check if we are joining a room via URL
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const room = urlParams.get("room");
      if (room) {
        setRoomId(room);
        socket.emit("join-room", room);
        
        // Fetch snippet
        fetch(`http://localhost:3001/api/snippet/${room}`)
          .then(res => res.json())
          .then(data => {
            if (data.code) setCode(data.code);
          }).catch(console.error);
      }
    }

    socket.on("code-update", (newCode) => {
       codeChangeFromSocket.current = true;
       setCode(newCode);
    });

    return () => {
      socket.off("code-update");
    };
  }, []);

  useEffect(() => {
     if (roomId && !codeChangeFromSocket.current) {
        socket.emit("code-change", { roomId, code });
     }
     codeChangeFromSocket.current = false;
  }, [code, roomId]);

  useEffect(() => {
    if (!monaco || !editorRef.current || !result) return;
    const model = editorRef.current.getModel();
    if (!model) return;

    let markers: any[] = [];
    if (result.errors?.length > 0) {
      markers = markers.concat(result.errors.map((err: any) => ({
        severity: monaco.MarkerSeverity.Error,
        message: `${err.phase} Error: ${err.message}\nSuggestion: ${err.suggestion}`,
        startLineNumber: err.line,
        startColumn: err.column,
        endLineNumber: err.line,
        endColumn: err.column + (err.length || 1),
      })));
    }
    
    if (result.smells?.length > 0) {
       markers = markers.concat(result.smells.map((smell: any) => ({
        severity: monaco.MarkerSeverity.Warning,
        message: `${smell.phase} Warning: ${smell.message}`,
        startLineNumber: smell.line,
        startColumn: smell.column,
        endLineNumber: smell.line,
        endColumn: smell.column + (smell.length || 1),
      })));
    }

    monaco.editor.setModelMarkers(model, "compiler", markers);

    const providerDisp = monaco.languages.registerCodeActionProvider("c", {
      provideCodeActions: (model, range, context) => {
         const actions = context.markers.filter(m => m.message.includes("Suggestion")).map(marker => {
            const suggestion = marker.message.split("Suggestion: ")[1];
            let text = "";
            if (suggestion?.includes("';'")) text = ";";
            else if (suggestion?.includes("')'")) text = ")";
            else return null;

            return {
              title: `✨ Auto-Fix: Insert '${text}'`,
              kind: "quickfix",
              diagnostics: [marker],
              edit: {
                 edits: [{
                    resource: model.uri,
                    textEdit: {
                       range: { startLineNumber: marker.endLineNumber, startColumn: marker.endColumn, endLineNumber: marker.endLineNumber, endColumn: marker.endColumn },
                       text: text
                    }
                 }]
              }
            };
         }).filter(Boolean);
         return { actions: actions as any, dispose: () => {} };
      }
    });

    return () => providerDisp.dispose();
  }, [result, monaco]);

  const handleCompile = async () => {
    setIsCompiling(true);
    setResult(null);
    setDebugStep(0);
    try {
      const response = await fetch("http://localhost:3001/api/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code })
      });
      const data = await response.json();
      setResult(data);
    } catch (error) {
      setResult({ success: false, errors: [{ phase: "Network", message: "Failed to connect to backend", line: 1, column: 1, suggestion: "" }]});
    } finally {
      setIsCompiling(false);
    }
  };

  const handleShare = async () => {
     setIsSharing(true);
     try {
       const res = await fetch("http://localhost:3001/api/snippet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code })
       });
       const data = await res.json();
       const url = new URL(window.location.href);
       url.searchParams.set("room", data.id);
       window.history.pushState({}, "", url);
       setRoomId(data.id);
       socket.emit("join-room", data.id);
       alert(`Collaboration URL generated! Share this link:\n${url.href}`);
     } catch(e) {
       console.error(e);
     } finally {
       setIsSharing(false);
     }
  };

  return (
    <div className="min-h-screen p-4 flex flex-col gap-4 max-w-[1600px] mx-auto">
      <header className="glass-panel rounded-2xl p-4 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-500 to-blue-500 flex items-center justify-center shadow-lg text-white font-bold text-xl">λ</div>
          <div>
            <h1 className="text-xl font-bold text-white text-glow">NexCompiler IDE <span className="text-xs bg-indigo-500 px-2 py-0.5 rounded-full">v2.0 Advanced</span></h1>
            <p className="text-xs text-white/50">Multi-Phase Error Detection & Tracing</p>
          </div>
        </div>
        
        <div className="flex gap-2">
           {roomId && (
               <div className="glass-button px-4 py-2 flex items-center gap-2 bg-indigo-500/20 text-indigo-300 pointer-events-none">
                  <Users size={16} /> Live sync enabled
               </div>
           )}
           <button onClick={handleShare} disabled={isSharing} className="glass-button px-6 py-2.5 flex items-center gap-2 border-white/20 hover:bg-white/10 text-white/80">
              <Share2 size={16} /> {isSharing ? "Saving..." : "Share Snippet"}
           </button>
           <button onClick={handleCompile} disabled={isCompiling} className="glass-button px-6 py-2.5 flex items-center gap-2 hover:shadow-[0_0_20px_rgba(59,130,246,0.5)] border-blue-500/30">
              {isCompiling ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Play size={16} className="text-blue-400" />}
              <span>Run Engine</span>
           </button>
        </div>
      </header>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-4 h-[calc(100vh-120px)]">
        <div className="glass-panel rounded-2xl overflow-hidden flex flex-col border border-white/5 shadow-2xl">
          <div className="bg-black/60 px-4 py-2 border-b border-white/5 flex gap-2 items-center text-sm text-white/60 justify-between">
            <div className="flex gap-2 items-center">
              <span className="w-3 h-3 rounded-full bg-red-500/80"></span>
              <span className="w-3 h-3 rounded-full bg-yellow-500/80"></span>
              <span className="w-3 h-3 rounded-full bg-green-500/80"></span>
              <span className="ml-2 font-mono">main.mc</span>
            </div>
          </div>
          <div className="flex-1 relative">
            <Editor height="100%" defaultLanguage="c" theme="vs-dark" value={code} onChange={(value) => setCode(value || "")} onMount={(editor) => { editorRef.current = editor; }} options={{ minimap: { enabled: false }, fontSize: 15, fontFamily: "JetBrains Mono, monospace" }} />
          </div>
        </div>

        <div className="flex flex-col gap-4 overflow-hidden">
          <div className="flex gap-2">
            <button onClick={() => setActiveTab("phases")} className={cn("px-4 py-2 rounded-lg text-sm font-medium transition", activeTab === "phases" ? "bg-white/10 text-white" : "text-white/50 hover:bg-white/5")}>Pipeline</button>
            <button onClick={() => setActiveTab("ast")} className={cn("px-4 py-2 rounded-lg text-sm font-medium transition", activeTab === "ast" ? "bg-white/10 text-white" : "text-white/50 hover:bg-white/5")}>Interactive AST</button>
            <button onClick={() => setActiveTab("ir")} className={cn("px-4 py-2 rounded-lg text-sm font-medium transition", activeTab === "ir" ? "bg-white/10 text-white" : "text-white/50 hover:bg-white/5")}>IR Viewer</button>
            <button onClick={() => setActiveTab("debugger")} className={cn("px-4 py-2 rounded-lg text-sm font-medium transition", activeTab === "debugger" ? "bg-white/10 text-white" : "text-white/50 hover:bg-white/5")}>Debugger Trace</button>
          </div>

          <div className="glass-panel flex-1 rounded-2xl p-5 flex flex-col gap-4 overflow-hidden relative">
             {activeTab === "phases" && (
                <div className="flex flex-col gap-3 h-full overflow-y-auto w-full">
                  <h2 className="flex items-center gap-2 text-white/80 font-medium mb-2"><Layers size={18} className="text-purple-400" /> Metrics</h2>
                  {result ? (
                    <>
                      <PhaseCard title="Lexical Analysis" passed={!result.errors?.some((e:any) => e.phase === "Lexical")} metrics={`Tokens: ${result.tokens?.length || 0}`} />
                      <PhaseCard title="Syntax Analysis" passed={!result.errors?.some((e:any) => e.phase === "Syntax" || e.phase === "Lexical")} metrics={`Nodes: ${result.ast?.body?.length || 0}`} />
                      <PhaseCard title="Semantic Analysis" passed={result.success} metrics={`Types Validated`} />
                      <PhaseCard title="Linter (Code Smells)" passed={result.smells?.length === 0} metrics={`${result.smells?.length || 0} issues`} isWarning={result.smells?.length > 0} />
                      
                      <div className="mt-4 flex flex-col h-full overflow-y-auto">
                        <h2 className="text-white/80 font-medium mb-2">{result.success ? "Output" : "Diagnostics"}</h2>
                        {result.success ? (
                          <pre className="text-green-300 text-sm bg-black/50 p-4 rounded-xl border border-white/5">{result.output || "Execution finished."}</pre>
                        ) : (
                          <div className="flex flex-col gap-2">
                             {result.errors.map((e:any, idx:number) => <ErrCard key={idx} e={e} />)}
                          </div>
                        )}
                        {result.smells?.map((e:any, idx:number) => <ErrCard key={"smell"+idx} e={e} bg="bg-yellow-950/30" border="border-yellow-500/20" text="text-yellow-200" tagColor="bg-yellow-500/20 text-yellow-300" />)}
                      </div>
                    </>
                  ) : <div className="m-auto text-white/30 text-sm">Run engine to see stats.</div>}
                </div>
             )}

             {activeTab === "ast" && (
               <div className="h-full w-full">
                  {result?.ast ? <ASTViewer ast={result.ast} /> : <div className="text-white/30 text-sm flex h-full items-center justify-center">AST Not Available</div>}
               </div>
             )}

             {activeTab === "ir" && (
               <div className="h-full w-full flex flex-col">
                  {result?.irCode ? <pre className="font-mono text-xs text-blue-300 bg-black/50 p-4 rounded-xl flex-1 overflow-auto border border-white/5">{result.irCode}</pre> : <div className="text-white/30 text-sm flex h-full items-center justify-center">IR Not Generated</div>}
               </div>
             )}

             {activeTab === "debugger" && (
                <div className="h-full w-full flex flex-col gap-4">
                   {result?.traces?.length > 0 ? (
                      <>
                        <div className="flex gap-2 items-center bg-black/40 p-2 rounded-lg border border-white/5">
                           <button onClick={() => setDebugStep(Math.max(0, debugStep-1))} disabled={debugStep===0} className="px-3 py-1 bg-white/10 rounded hover:bg-white/20 disabled:opacity-50 text-white">Back</button>
                           <span className="text-xs text-white/60 mx-4">Step {debugStep + 1} of {result.traces.length}</span>
                           <button onClick={() => setDebugStep(Math.min(result.traces.length-1, debugStep+1))} disabled={debugStep===result.traces.length-1} className="px-3 py-1 bg-white/10 rounded hover:bg-white/20 disabled:opacity-50 text-white">Forward</button>
                        </div>
                        <div className="flex flex-col gap-2 flex-1">
                           <div className="text-xs text-white/60 mb-1">State at Execution Line {result.traces[debugStep].line}:</div>
                           <pre className="font-mono text-sm text-green-200 bg-black/50 p-4 rounded-xl border border-white/5 overflow-auto flex-1">
                              Output:<br/>{JSON.stringify(result.traces[debugStep].output, null, 2)}<br/><br/>
                              Environment: <br/>{JSON.stringify(result.traces[debugStep].environment, null, 2)}
                           </pre>
                        </div>
                      </>
                   ) : <div className="text-white/30 text-sm flex h-full items-center justify-center">Run the engine successfully to generate traces.</div>}
                </div>
             )}
          </div>
        </div>
      </div>
    </div>
  );
}

function PhaseCard({ title, passed, metrics, isWarning }: any) {
  return (
    <div className={cn("p-3 rounded-xl flex justify-between items-center border", isWarning ? "bg-yellow-500/10 border-yellow-500/30" : passed ? "bg-green-500/10 border-green-500/30" : "bg-red-500/10 border-red-500/30")}>
       <div><h3 className={cn("text-sm font-medium", isWarning ? "text-yellow-300" : passed ? "text-green-300" : "text-red-300")}>{title}</h3><p className="text-xs text-white/40">{metrics}</p></div>
    </div>
  );
}

function ErrCard({ e, bg="bg-red-950/30", border="border-red-500/20", text="text-red-200", tagColor="bg-red-500/20 text-red-300" }: any) {
  return (
    <div className={`${bg} ${border} border p-4 rounded-xl flex flex-col gap-2`}>
       <div className="flex items-center justify-between"><span className={`${tagColor} text-xs px-2 py-1 rounded-md font-mono font-bold`}>[Phase: {e.phase}]</span><span className="text-white/40 text-xs font-mono">Line {e.line}, Col {e.column}</span></div>
       <p className={`${text} text-sm`}>{e.message}</p>
       {e.suggestion && <div className="mt-2 text-xs bg-black/40 p-2 rounded-lg border border-white/5 text-yellow-100 flex items-start gap-2"><span className="text-yellow-500 font-bold">💡 Suggestion:</span><span className="leading-relaxed">{e.suggestion}</span></div>}
    </div>
  );
}
