import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node,
} from '@xyflow/react';
import { FastForward, LayoutGrid, Pause, Play, RotateCcw } from 'lucide-react';
import { edgeTypes } from './components/CustomEdge';
import { nodeTypes } from './components/CustomNodes';
import { UniverseView } from './components/UniverseView';
import { buildEditorialLayout } from './layout';
import { stepRepulsion } from './physics';
import type { CaseGraph, GraphEvent } from './types';

const SAMPLE_GRAPH: CaseGraph = {
  case: {
    id: 'sample-demo',
    title: 'Sample Cascade (run collector to load real exports)',
    note: {
      text: 'The cited Le Monde article states the opposite of the claim made in this post.',
      created_iso: '2026-03-02T14:00:00Z',
      first_shown_iso: '2026-03-02T15:10:00Z',
    },
  },
  nodes: [
    {
      id: 'web:demo1',
      kind: 'source',
      platform: 'web',
      lane: 'press',
      time_iso: '2026-03-02T08:10:00Z',
      created_ms: 1772439000000,
      title: 'Rapport officiel : les chiffres réels publiés ce matin',
      text: 'Rapport officiel : les chiffres réels publiés ce matin.',
      author: 'lemonde.fr',
      metrics: { likes: 0, retweets: 0, quotes: 0, replies: 0, views: 0 },
      image: null,
      url: 'https://lemonde.fr',
      has_note: false,
      discovery_order: 2,
      role: 'origin',
    },
    {
      id: 'x:1001',
      kind: 'post',
      platform: 'x',
      lane: 'x',
      time_iso: '2026-03-02T09:15:00Z',
      created_ms: 1772442900000,
      title: 'Regardez ce que révèle cet article du Monde…',
      text: 'Regardez ce que révèle cet article du Monde…',
      author: 'Compte X #1',
      metrics: { likes: 420, retweets: 180, quotes: 30, replies: 50, views: 21000 },
      image: null,
      url: 'https://x.com/i/web/status/1001',
      has_note: false,
      discovery_order: 1,
      role: 'patient_zero_x',
    },
    {
      id: 'x:1002',
      kind: 'post',
      platform: 'x',
      lane: 'x',
      time_iso: '2026-03-02T10:45:00Z',
      created_ms: 1772448300000,
      title: 'SCANDALE : le gouvernement cache la vérité selon Le Monde !',
      text: 'SCANDALE : le gouvernement cache la vérité selon Le Monde !',
      author: 'ComptePublicFR',
      metrics: { likes: 1240, retweets: 430, quotes: 85, replies: 112, views: 98000 },
      image: null,
      url: 'https://x.com/i/web/status/1002',
      has_note: true,
      discovery_order: 0,
      role: 'seed',
    },
  ],
  edges: [
    {
      id: 'QUOTES:x:1001->x:1002',
      source: 'x:1001',
      target: 'x:1002',
      type: 'QUOTES',
      delta_t_ms: 5400000,
      confidence: 1.0,
      weight: 3.2,
    },
  ],
  events: [],
};

function ObservatoryCanvas() {
  const { fitView } = useReactFlow();
  const [appMode, setAppMode] = useState<'universe' | 'case'>('universe');
  const [universeReset, setUniverseReset] = useState<number>(0);
  const [availableFiles, setAvailableFiles] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<string>('__sample__');
  const [graph, setGraph] = useState<CaseGraph>(SAMPLE_GRAPH);

  const [expandedClusters, setExpandedClusters] = useState<Set<string>>(() => new Set());
  const [layoutVersion, setLayoutVersion] = useState<number>(0);

  const [rfNodes, setRfNodes, onNodesChange] = useNodesState<Node>([]);
  const [allEdges, setAllEdges] = useState<Edge[]>([]);
  const [events, setEvents] = useState<GraphEvent[]>([]);

  const [stepIndex, setStepIndex] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(1.5);
  const [expandedNodeId, setExpandedNodeId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const isClusterToggleRef = useRef<boolean>(false);
  const homePositionsRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const draggingIdRef = useRef<string | null>(null);
  const expandedIdRef = useRef<string | null>(null);
  const rafRef = useRef<number | null>(null);

  expandedIdRef.current = expandedNodeId;

  const wakePhysics = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    let frames = 0;
    const tick = () => {
      frames += 1;
      let shouldContinue = false;
      setRfNodes((prev) => {
        if (prev.length === 0) return prev;
        const { nextNodes, maxMove } = stepRepulsion(
          prev,
          homePositionsRef.current,
          expandedIdRef.current,
          draggingIdRef.current
        );
        shouldContinue = (maxMove > 0.22 && frames < 95) || draggingIdRef.current !== null;
        return nextNodes;
      });
      if (shouldContinue) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [setRfNodes]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  useEffect(() => {
    wakePhysics();
  }, [expandedNodeId, wakePhysics]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpandedNodeId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Discover exported cases
  useEffect(() => {
    fetch('/exports/index.json')
      .then((r) => (r.ok ? r.json() : []))
      .then((list: string[]) => {
        if (Array.isArray(list) && list.length > 0) {
          setAvailableFiles(list);
          setSelectedFile(list[0]);
        }
      })
      .catch(() => {});
  }, []);

  // Load selected case
  useEffect(() => {
    setExpandedClusters(new Set());
    setExpandedNodeId(null);
    if (selectedFile === '__sample__') {
      setGraph(SAMPLE_GRAPH);
      return;
    }
    fetch(`/exports/${selectedFile}`)
      .then((r) => r.json())
      .then((g: CaseGraph) => setGraph(g))
      .catch(() => setGraph(SAMPLE_GRAPH));
  }, [selectedFile]);

  const handleToggleCluster = useCallback((clusterId: string) => {
    isClusterToggleRef.current = true;
    setExpandedClusters((prev) => {
      const next = new Set(prev);
      if (next.has(clusterId)) next.delete(clusterId);
      else next.add(clusterId);
      return next;
    });
  }, []);

  // Build layout whenever graph, expandedClusters, or layoutVersion changes
  useEffect(() => {
    const built = buildEditorialLayout(graph, expandedClusters, handleToggleCluster);

    setRfNodes((prevNodes) => {
      // Preserve dragged positions when toggling a cluster; reset positions when switching cases or clicking Reset Layout
      if (isClusterToggleRef.current && prevNodes.length > 0) {
        const prevPos = new Map(prevNodes.map((n) => [n.id, n.position]));
        const merged = built.nodes.map((n) => ({
          ...n,
          position: prevPos.get(n.id) || n.position,
        }));
        built.nodes.forEach((n) => {
          if (!homePositionsRef.current.has(n.id)) {
            homePositionsRef.current.set(n.id, { ...n.position });
          }
        });
        return merged;
      }
      homePositionsRef.current = new Map(built.nodes.map((n) => [n.id, { ...n.position }]));
      return built.nodes;
    });

    setAllEdges(built.edges);
    setEvents(built.events);

    if (isClusterToggleRef.current) {
      // Immediately reveal expanded cluster mini-cards without restarting animation
      setStepIndex(built.events.length);
      setPlaying(false);
      isClusterToggleRef.current = false;
      setTimeout(() => {
        wakePhysics();
        fitView({ padding: 0.14, duration: 320 });
      }, 40);
    } else {
      setStepIndex(0);
      setPlaying(true);
      setTimeout(() => {
        wakePhysics();
        fitView({ padding: 0.16, duration: 350 });
      }, 60);
    }
  }, [graph, expandedClusters, layoutVersion, handleToggleCluster, setRfNodes, fitView, wakePhysics]);

  // Assembly animation timer
  const totalEvents = events.length;
  useEffect(() => {
    if (!playing || stepIndex >= totalEvents) {
      if (stepIndex >= totalEvents && playing) setPlaying(false);
      return;
    }
    const intervalMs = Math.max(50, Math.round(230 / speed));
    timerRef.current = window.setTimeout(() => {
      setStepIndex((prev) => Math.min(totalEvents, prev + 1));
    }, intervalMs);

    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };
  }, [playing, stepIndex, totalEvents, speed]);

  const focusId = hoveredId || expandedNodeId || null;

  const { visibleNodes, visibleEdges } = useMemo(() => {
    const activeNodeIds = new Set<string>();
    const activeEdgeIds = new Set<string>();
    const limit = Math.min(stepIndex, events.length);
    for (let i = 0; i < limit; i++) {
      const ev = events[i];
      if (ev.op === 'add_node') activeNodeIds.add(ev.id);
      else if (ev.op === 'add_edge') activeEdgeIds.add(ev.id);
    }

    const vEdges = allEdges.filter((e) => activeEdgeIds.has(e.id));

    let highlightIds: Set<string> | null = null;
    if (focusId) {
      highlightIds = new Set([focusId]);
      for (const e of vEdges) {
        if (e.source === focusId) highlightIds.add(e.target);
        if (e.target === focusId) highlightIds.add(e.source);
      }
    }

    const vNodes = rfNodes
      .filter((n) => activeNodeIds.has(n.id))
      .map((n) => {
        if (n.type === 'stage') return n;
        const isExpanded = n.id === expandedNodeId;
        return {
          ...n,
          zIndex: isExpanded ? 100 : 1,
          data: {
            ...n.data,
            expanded: isExpanded,
            dimmed: highlightIds ? !highlightIds.has(n.id) : false,
          },
        };
      });

    const styledEdges = vEdges.map((e) => ({
      ...e,
      style: highlightIds
        ? { opacity: e.source === focusId || e.target === focusId ? 1 : 0.14 }
        : undefined,
    }));

    return { visibleNodes: vNodes, visibleEdges: styledEdges };
  }, [rfNodes, allEdges, events, stepIndex, focusId, expandedNodeId]);

  const handleRestart = useCallback(() => {
    setStepIndex(0);
    setPlaying(true);
  }, []);

  const handleSkipEnd = useCallback(() => {
    setPlaying(false);
    setStepIndex(totalEvents);
  }, [totalEvents]);

  const handleResetLayout = useCallback(() => {
    if (appMode === 'universe') {
      setUniverseReset((v) => v + 1);
      return;
    }
    isClusterToggleRef.current = false;
    setExpandedClusters(new Set());
    setExpandedNodeId(null);
    setLayoutVersion((v) => v + 1);
  }, [appMode]);

  const handleOpenCaseFromUniverse = useCallback((file: string) => {
    setSelectedFile(file);
    setAppMode('case');
  }, []);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0A0C10] text-white overflow-hidden">
      {/* Modern, Uncluttered Header */}
      <header className="h-16 px-6 border-b border-white/10 bg-[#0D1118]/95 backdrop-blur flex items-center justify-between gap-4 shrink-0 z-20">
        {/* Left: Brand & Active Title */}
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-3 h-3 rounded-full bg-[#38BDF8] shadow-[0_0_12px_#38BDF8] shrink-0" />
          <div className="min-w-0">
            <div className="text-[15px] font-bold tracking-tight text-white truncate">
              {appMode === 'universe' ? 'Narrative Observatory France' : graph.case.title}
            </div>
            <div className="text-xs text-[#8A94A6] truncate">
              {appMode === 'universe'
                ? 'Interactive Narrative Constellation · Drag systems or click any orb to inspect'
                : 'Drag cards to rearrange · Click any card to read inline · Click orb to expand spread'}
            </div>
          </div>
        </div>

        {/* Center: Universe | Case View Pill Toggle */}
        <div className="flex items-center bg-[#141A26] border border-white/12 rounded-full p-1 shrink-0">
          <button
            onClick={() => setAppMode('universe')}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              appMode === 'universe'
                ? 'bg-[#2997FF] text-white shadow-[0_0_16px_rgba(41,151,255,0.45)]'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Universe
          </button>
          <button
            onClick={() => setAppMode('case')}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              appMode === 'case'
                ? 'bg-[#2997FF] text-white shadow-[0_0_16px_rgba(41,151,255,0.45)]'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Case View
          </button>
        </div>

        {/* Right: Context-specific Controls */}
        <div className="flex items-center gap-2.5 shrink-0">
          {appMode === 'universe' ? (
            <>
              <span className="px-3 py-1.5 rounded-full bg-[#141A26] border border-white/10 text-xs font-medium text-[#CBD5E1]">
                All · {availableFiles.length || 1} Cases
              </span>
              <span className="px-3 py-1.5 rounded-full bg-[#141A26] border border-white/10 text-xs font-mono-label text-[#94A3B8]">
                Oct–Nov 2026
              </span>
              <button
                onClick={handleResetLayout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#141A26] border border-white/12 text-xs font-medium text-[#CBD5E1] hover:text-white hover:border-white/25 transition-colors cursor-pointer"
              >
                <LayoutGrid className="w-3.5 h-3.5" /> Reset
              </button>
            </>
          ) : (
            <>
              <select
                value={selectedFile}
                onChange={(e) => setSelectedFile(e.target.value)}
                aria-label="Select case"
                className="bg-[#141A26] border border-white/12 rounded-lg px-3 py-2 text-xs font-medium text-white focus:outline-none focus:border-[#2997FF] cursor-pointer"
              >
                {availableFiles.length === 0 && (
                  <option value="__sample__">Demo Cascade</option>
                )}
                {availableFiles.map((f) => (
                  <option key={f} value={f}>
                    Case: {f.replace('.graph.json', '')}
                  </option>
                ))}
              </select>

              <button
                onClick={handleResetLayout}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#141A26] border border-white/12 text-xs font-medium text-[#CBD5E1] hover:text-white hover:border-white/25 transition-colors cursor-pointer"
                title="Snap all cards back to default layout"
              >
                <LayoutGrid className="w-3.5 h-3.5" /> Reset
              </button>

              <div className="flex items-center gap-1 bg-[#141A26] border border-white/12 rounded-lg p-1">
                <button
                  onClick={() => {
                    if (stepIndex >= totalEvents) setStepIndex(0);
                    setPlaying((p) => !p);
                  }}
                  className="p-1.5 rounded-md hover:bg-white/10 text-white transition-colors cursor-pointer"
                  title={playing ? 'Pause' : 'Play'}
                >
                  {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </button>
                <button
                  onClick={handleRestart}
                  className="p-1.5 rounded-md hover:bg-white/10 text-[#94A3B8] hover:text-white transition-colors cursor-pointer"
                  title="Replay animation"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  onClick={handleSkipEnd}
                  className="p-1.5 rounded-md hover:bg-white/10 text-[#94A3B8] hover:text-white transition-colors cursor-pointer"
                  title="Show full timeline"
                >
                  <FastForward className="w-4 h-4" />
                </button>
                <select
                  value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                  aria-label="Playback speed"
                  className="bg-transparent px-1.5 py-1 text-xs font-mono-label text-[#94A3B8] focus:outline-none cursor-pointer"
                >
                  <option value={0.5}>0.5x</option>
                  <option value={1}>1x</option>
                  <option value={1.5}>1.5x</option>
                  <option value={3}>3x</option>
                </select>
              </div>
            </>
          )}
        </div>
      </header>

      {/* Main Interactive Canvas */}
      <div className="flex-1 flex min-h-0 relative">
        {appMode === 'universe' ? (
          <ReactFlowProvider>
            <UniverseView
              availableFiles={availableFiles}
              onSelectCase={handleOpenCaseFromUniverse}
              resetToken={universeReset}
            />
          </ReactFlowProvider>
        ) : (
          <div className="flex-1 h-full">
            <ReactFlow
              nodes={visibleNodes}
              edges={visibleEdges}
              onNodesChange={onNodesChange}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              nodesDraggable={true}
              onNodeClick={(_, node) => {
                if (node.type === 'stage' || node.type === 'cluster') return;
                setExpandedNodeId((prev) => (prev === node.id ? null : node.id));
              }}
              onNodeDragStart={(_, node) => {
                draggingIdRef.current = node.id;
                wakePhysics();
              }}
              onNodeDrag={(_, node) => {
                homePositionsRef.current.set(node.id, { ...node.position });
                if (rafRef.current === null) wakePhysics();
              }}
              onNodeDragStop={(_, node) => {
                homePositionsRef.current.set(node.id, { ...node.position });
                draggingIdRef.current = null;
                wakePhysics();
              }}
              onNodeMouseEnter={(_, node) => {
                if (node.type !== 'stage') setHoveredId(node.id);
              }}
              onNodeMouseLeave={() => setHoveredId(null)}
              onPaneClick={() => setExpandedNodeId(null)}
              fitView
              minZoom={0.25}
              maxZoom={2}
              proOptions={{ hideAttribution: true }}
            >
              <Background variant={BackgroundVariant.Dots} color="#1E2636" gap={28} size={1.2} />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ReactFlowProvider>
      <ObservatoryCanvas />
    </ReactFlowProvider>
  );
}
