"use client";

import { useMemo } from "react";
import { ReactFlow, Background, Controls, MarkerType } from "@xyflow/react";
import '@xyflow/react/dist/style.css';

export default function ASTViewer({ ast }: { ast: any }) {
  const { nodes, edges } = useMemo(() => {
    if (!ast) return { nodes: [], edges: [] };
    
    let n: any[] = [];
    let e: any[] = [];
    let idCounter = 0;

    const traverse = (node: any, parentId: string | null = null, depth = 0, siblingIdx = 0, isKey: string | null = null) => {
      if (!node || typeof node !== "object") return;

      const currentId = `node-${idCounter++}`;
      
      let label = node.type || "Node";
      if (node.type === "Literal") label = `Literal (${node.value})`;
      if (node.type === "Identifier") label = `Id (${node.value})`;
      if (node.type === "BinaryExpression") label = `Op (${node.operator})`;
      if (node.type === "VariableDeclaration") label = `VarDecl (${node.varType} ${node.name})`;

      n.push({
        id: currentId,
        data: { label: isKey ? `${isKey}: ${label}` : label },
        position: { x: siblingIdx * 200, y: depth * 100 }, // basic positioning layout
        style: {
          background: "rgba(0,0,0,0.6)",
          color: "white",
          border: "1px solid rgba(255,255,255,0.2)",
          borderRadius: "8px"
        }
      });

      if (parentId) {
        e.push({
          id: `e-${parentId}-${currentId}`,
          source: parentId,
          target: currentId,
          animated: true,
          style: { stroke: "#fff" },
          markerEnd: { type: MarkerType.ArrowClosed, color: "#fff" }
        });
      }

      let childIdx = 0;
      for (const key in node) {
        if (key === "type" || key === "line" || key === "column" || key === "loc") continue;
        
        const child = node[key];
        if (Array.isArray(child)) {
          child.forEach((c) => {
             traverse(c, currentId, depth + 1, childIdx - (child.length/2), key);
             childIdx++;
          });
        } else if (child && typeof child === "object") {
          traverse(child, currentId, depth + 1, childIdx, key);
          childIdx++;
        }
      }
    };

    traverse(ast);
    return { nodes: n, edges: e };
  }, [ast]);

  if (!ast) return <div className="p-4 text-white/40">No AST generated yet...</div>;

  return (
    <div style={{ width: "100%", height: "100%" }} className="rounded-xl overflow-hidden">
      <ReactFlow nodes={nodes} edges={edges} fitView colorMode="dark">
        <Background gap={20} color="rgba(255,255,255,0.1)" />
        <Controls />
      </ReactFlow>
    </div>
  );
}
