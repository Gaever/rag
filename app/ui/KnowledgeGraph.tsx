"use client";

import cytoscape from "cytoscape";
import { useEffect, useRef } from "react";
import type { KnowledgeGraph } from "@/lib/types";

export default function KnowledgeGraphView({ graph }: { graph: KnowledgeGraph }) {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!element.current) return;
    const cy = cytoscape({ container: element.current, elements: [
      ...graph.nodes.map((node) => ({ data: node })),
      ...graph.edges.map((edge) => ({ data: { id: `${edge.source}-${edge.target}-${edge.label}`, ...edge } })),
    ], style: [
      { selector: "node", style: { "background-color": "#6d5bd0", label: "data(label)", color: "#24221f", "font-size": "10px", "text-wrap": "wrap", "text-max-width": "110px", "text-valign": "bottom", "text-margin-y": 5, width: 18, height: 18 } },
      { selector: "node[type = 'claim']", style: { "background-color": "#d77d45", width: 24, height: 24 } },
      { selector: "node[type = 'theme']", style: { "background-color": "#287a5c", width: 21, height: 21 } },
      { selector: "node[type = 'source']", style: { "background-color": "#77736d", shape: "round-rectangle", width: 28, height: 20 } },
      { selector: "edge", style: { width: 1, "line-color": "#b8b0e8", "target-arrow-color": "#b8b0e8", "target-arrow-shape": "triangle", "curve-style": "bezier", label: "", "font-size": "8px", color: "#77736d", "text-background-color": "#fff", "text-background-opacity": 1, "text-background-padding": "2px" } },
    ], layout: { name: "cose", animate: false, padding: 48, nodeDimensionsIncludeLabels: true, idealEdgeLength: 120, nodeRepulsion: 180000, componentSpacing: 80 },
  });
    cy.on("mouseover", "edge", (event) => event.target.style("label", event.target.data("label")));
    cy.on("mouseout", "edge", (event) => event.target.style("label", ""));
    return () => cy.destroy();
  }, [graph]);
  return graph.nodes.length ? <div className="graphCanvas" ref={element} /> : <p className="muted graphEmpty">Загрузите источник — здесь появятся его сущности и связи.</p>;
}
