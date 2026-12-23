import React, { useEffect, useRef } from 'react';
import mermaid from 'mermaid';

interface MermaidViewerProps {
  chart: string;
  className?: string;
}

export const MermaidViewer: React.FC<MermaidViewerProps> = ({ chart, className = '' }) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    mermaid.initialize({
      startOnLoad: false,
      theme: 'base',
      themeVariables: {
        primaryColor: '#7d6254',
        primaryTextColor: '#ffffff',
        primaryBorderColor: '#4a382d',
        lineColor: '#7d6254',
        secondaryColor: '#f6eee6',
        tertiaryColor: '#ffffff',
        fontFamily: 'Lato, Segoe UI, sans-serif',
      },
      securityLevel: 'loose',
    });

    const renderChart = async () => {
      if (containerRef.current) {
        try {
          const uniqueId = `mermaid-${Math.random().toString(36).substring(2, 9)}`;
          const { svg } = await mermaid.render(uniqueId, chart);
          if (containerRef.current) {
            containerRef.current.innerHTML = svg;
          }
        } catch (e) {
          console.error('Mermaid render error', e);
        }
      }
    };

    renderChart();
  }, [chart]);

  return <div ref={containerRef} className={`overflow-x-auto ${className}`} />;
};
