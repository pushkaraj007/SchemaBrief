import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  BarChart3,
  GitCompareArrows,
  HardDrive,
  Loader2,
  Merge,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Sun,
  Table2,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react';
import { SchemaBriefLogo } from '../components/studio/SchemaBriefLogo.tsx';
import { TabExplainerBanner } from '../components/studio/TabExplainerBanner.tsx';
import { WelcomeLanding, type StudioTab } from '../components/studio/WelcomeLanding.tsx';
import { useToast } from '../components/Toast.tsx';
import { parseSchemaInput } from '../engine/ddlParser.ts';

const LazyLoadDataModal = lazy(() =>
  import('../components/schemabrief/LoadDataModal.tsx').then((m) => ({
    default: m.LoadDataModal,
  })),
);
const LazySettingsDrawer = lazy(() =>
  import('../components/schemabrief/SettingsDrawer.tsx').then((m) => ({
    default: m.SettingsDrawer,
  })),
);
const LazyLocalSnapshotsPopover = lazy(() =>
  import('../components/studio/LocalSnapshotsPopover.tsx').then((m) => ({
    default: m.LocalSnapshotsPopover,
  })),
);
const LazyDataCatalogSidebar = lazy(() =>
  import('../components/studio/DataCatalogSidebar.tsx').then((m) => ({
    default: m.DataCatalogSidebar,
  })),
);
const LazyExploreView = lazy(() =>
  import('../components/studio/ExploreView.tsx').then((m) => ({ default: m.ExploreView })),
);
const LazyVisualsStudioView = lazy(() =>
  import('../components/studio/VisualsStudioView.tsx').then((m) => ({
    default: m.VisualsStudioView,
  })),
);
const LazyCompareDiffView = lazy(() =>
  import('../components/studio/CompareDiffView.tsx').then((m) => ({
    default: m.CompareDiffView,
  })),
);
const LazyMixMatchView = lazy(() =>
  import('../components/studio/MixMatchView.tsx').then((m) => ({ default: m.MixMatchView })),
);
const LazyQueryLabView = lazy(() =>
  import('../components/studio/QueryLabView.tsx').then((m) => ({ default: m.QueryLabView })),
);
import {
  detectValueOverlapJoins,
  dropDuckDbTables,
  exportDuckDbTableCsv,
  getDuckDbConnection,
  inspectExcelWorkbook,
  loadExcelSheetsIntoDuckDb,
  loadLocalFileIntoDuckDb,
  quoteIdent,
  restoreDuckDbTableFromCsv,
} from '../engine/duckdbSandbox.ts';
import {
  clearActiveWorkspaceOnly,
  createNamedSnapshot,
  deleteNamedSnapshot,
  listNamedSnapshots,
  loadActiveWorkspace,
  loadDismissedTabTips,
  loadNamedSnapshot,
  renameNamedSnapshot,
  saveActiveWorkspace,
  saveDismissedTabTips,
  wipeAllLocalSchemaBriefData,
  type PersistedDiffState,
  type PersistedMixState,
  type PersistedQueryLabState,
  type PersistedTableExploreState,
  type PersistedTableVisualState,
  type PersistedWorkspacePayload,
  type StudioTabId,
  type WorkspaceSnapshotMeta,
} from '../engine/localWorkspaceStore.ts';
import { loadCommerceSamplePackIntoDuckDb } from '../engine/sampleCommercePack.ts';
import { analyzeSchema } from '../engine/schemaAnalyzer.ts';
import {
  loadByokConfig,
  loadUserNicknames,
  saveByokConfig,
  saveUserNicknames,
} from '../engine/storage.ts';
import {
  clearOriginalBaselines,
  pickDefaultDashboardTable,
} from '../engine/workbenchEngine.ts';
import type {
  ByokConfig,
  ExcelWorkbookInspect,
  ParsedSchema,
  ParsedTable,
  SqlDialect,
  UserNicknames,
} from '../engine/types.ts';
import { useEditorialTheme } from '../utils/theme.ts';

function mergeParsedSchemas(base: ParsedSchema, incoming: ParsedSchema): ParsedSchema {
  const map = new Map<string, ParsedTable>();
  for (const t of base.tables) map.set(t.name.toUpperCase(), t);
  for (const t of incoming.tables) map.set(t.name.toUpperCase(), t);
  const tables = Array.from(map.values());
  return {
    sourceName: `${base.sourceName} + ${incoming.sourceName}`,
    sourceKind:
      base.sourceKind === 'file-upload' || incoming.sourceKind === 'file-upload'
        ? 'file-upload'
        : incoming.sourceKind,
    rawText: [base.rawText, incoming.rawText].filter(Boolean).join('\n\n'),
    tables,
    parseWarnings: [...base.parseWarnings, ...incoming.parseWarnings],
  };
}

interface NavTabDef {
  id: StudioTab;
  label: string;
  mobileLabel: string;
  icon: typeof Table2;
}

const TAB_EXPLAINERS: Record<StudioTabId, { title: string; description: string }> = {
  explore: {
    title: 'Explore Studio',
    description:
      'Inspect column histograms, click any cell to edit, add new rows locally, run smart data cleaning with before/after value fitting and Undo, or build pivot tables and formula columns.',
  },
  visuals: {
    title: 'Visuals Studio',
    description:
      'Build interactive dashboards that stay saved locally. Drag card headers to reorder, drag right or bottom grips to resize, and click any bar to cross-filter.',
  },
  diff: {
    title: 'Table Diff',
    description:
      'Compare any two files or versions side-by-side to catch added, removed, and modified cells along with exact numeric deltas.',
  },
  mix: {
    title: 'Merge, Lookup & Relationship Map',
    description:
      'Combine two tables cleanly (like Excel VLOOKUP/XLOOKUP or Power Query Merge), catch duplicate keys before rows multiply, save merged results as a live table, or browse the visual Relationship Map.',
  },
  sql: {
    title: 'Query Lab SQL IDE',
    description:
      'Browse tables and insert columns on the left, build queries visually or write DuckDB SQL directly, format, save reusable snippets, and track query history with live execution timers.',
  },
};

function mapStudioTabToId(tab: StudioTab): StudioTabId {
  if (tab === 'query') return 'sql';
  if (tab === 'explore' || tab === 'visuals' || tab === 'diff' || tab === 'mix') return tab;
  return 'explore';
}

function mapIdToStudioTab(id: StudioTabId): StudioTab {
  return id === 'sql' ? 'query' : id;
}

export function SchemaBriefPage({ initialTab = 'welcome' }: { initialTab?: StudioTab }) {
  const { dark, toggleTheme } = useEditorialTheme();
  const { toast } = useToast();
  const location = useLocation();

  const [activeTab, setActiveTab] = useState<StudioTab>(initialTab);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loadModalOpen, setLoadModalOpen] = useState(false);
  const [loadModalAppendMode, setLoadModalAppendMode] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [snapshotsOpen, setSnapshotsOpen] = useState(false);

  // Core workspace data
  const [ddlText, setDdlText] = useState('');
  const [parsedSchema, setParsedSchema] = useState<ParsedSchema | null>(null);
  const [nicknames, setNicknames] = useState<UserNicknames>(() => loadUserNicknames());
  const [dialect, setDialect] = useState<SqlDialect>('DuckDB');
  const [byok, setByok] = useState<ByokConfig>(() => loadByokConfig());

  const [loadingFile, setLoadingFile] = useState(false);
  const [hydratingWorkspace, setHydratingWorkspace] = useState(true);
  const [pendingExcel, setPendingExcel] = useState<ExcelWorkbookInspect | null>(null);
  const [activeTable, setActiveTable] = useState('');
  const [injectedSql, setInjectedSql] = useState<{ sql: string; nonce: number } | null>(null);
  const [quickChartRequest, setQuickChartRequest] = useState<{
    table: string;
    column: string;
    nonce: number;
  } | null>(null);

  // Per-tab persistent states (survive both tab switching AND page refresh via IndexedDB)
  const [visualsByTable, setVisualsByTable] = useState<Record<string, PersistedTableVisualState>>(
    {},
  );
  const [exploreByTable, setExploreByTable] = useState<Record<string, PersistedTableExploreState>>(
    {},
  );
  const [diffState, setDiffState] = useState<PersistedDiffState | null>(null);
  const [mixState, setMixState] = useState<PersistedMixState | null>(null);
  const [queryLabState, setQueryLabState] = useState<PersistedQueryLabState | null>(null);

  // Local IndexedDB storage & snapshots metadata
  const tableCsvsRef = useRef<Record<string, string>>({});
  const [csvVersion, setCsvVersion] = useState(0);
  const [autoSaveBytes, setAutoSaveBytes] = useState(0);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [savingWorkspace, setSavingWorkspace] = useState(false);
  const [snapshots, setSnapshots] = useState<WorkspaceSnapshotMeta[]>([]);

  // Dismissible per-tab explainer banners
  const [dismissedTips, setDismissedTips] = useState<Record<StudioTabId, boolean>>(() =>
    loadDismissedTabTips(),
  );

  // Track hydration completion so auto-save never overwrites stored data before initial load finishes
  const hydrationReadyRef = useRef(false);

  // Snapshot CSV exporter helper: exports current DuckDB tables into tableCsvsRef for IndexedDB
  const syncTablesToCsvCache = useCallback(async (tables: ParsedTable[], isQueryable: boolean) => {
    if (!isQueryable || tables.length === 0) {
      tableCsvsRef.current = {};
      setCsvVersion((v) => v + 1);
      return;
    }
    const nextCache: Record<string, string> = {};
    for (const t of tables) {
      try {
        const csv = await exportDuckDbTableCsv(t.name);
        if (csv) {
          nextCache[t.name] = csv;
        } else if (tableCsvsRef.current[t.name]) {
          nextCache[t.name] = tableCsvsRef.current[t.name];
        }
      } catch {
        // Keep existing cached CSV if export temporarily fails
        if (tableCsvsRef.current[t.name]) {
          nextCache[t.name] = tableCsvsRef.current[t.name];
        }
      }
    }
    tableCsvsRef.current = nextCache;
    setCsvVersion((v) => v + 1);
  }, []);

  // Hydrate an entire PersistedWorkspacePayload into DuckDB-Wasm + React state
  const hydratePayload = useCallback(async (payload: PersistedWorkspacePayload) => {
    const existingNames = Object.keys(tableCsvsRef.current);
    if (existingNames.length > 0) {
      await dropDuckDbTables(existingNames);
    }

    const csvEntries = Object.entries(payload.tableCsvs || {});
    const tablesByName = new Map(
      (payload.parsedSchema?.tables || []).map((t) => [t.name, t.columns]),
    );
    if (csvEntries.length > 0) {
      for (const [tableName, csv] of csvEntries) {
        if (!csv) continue;
        try {
          await restoreDuckDbTableFromCsv(tableName, csv, tablesByName.get(tableName) || []);
        } catch {
          // Non-fatal: table schema remains readable
        }
      }
    }

    tableCsvsRef.current = { ...(payload.tableCsvs || {}) };
    setParsedSchema(payload.parsedSchema);
    setDdlText(payload.parsedSchema?.rawText ?? '');
    setActiveTable(payload.activeTable || payload.parsedSchema?.tables[0]?.name || '');
    setDialect(payload.dialect || 'DuckDB');
    setVisualsByTable(payload.visualsByTable || {});
    setExploreByTable(payload.exploreByTable || {});
    setDiffState(payload.diffState ?? null);
    setMixState(payload.mixState ?? null);
    setQueryLabState(payload.queryLabState ?? null);

    if (payload.parsedSchema && payload.parsedSchema.tables.length > 0) {
      setActiveTab(mapIdToStudioTab(payload.activeTab));
    } else {
      setActiveTab('welcome');
    }
    setLastSavedAt(payload.updatedAt || Date.now());
    setCsvVersion((v) => v + 1);
  }, []);

  // Initial mount: restore auto-saved workspace + load snapshots list from IndexedDB
  useEffect(() => {
    let cancelled = false;
    async function initLocalWorkspace() {
      try {
        const [saved, snapList] = await Promise.all([
          loadActiveWorkspace(),
          listNamedSnapshots(),
        ]);
        if (cancelled) return;
        setSnapshots(snapList);
        if (saved && saved.parsedSchema && saved.parsedSchema.tables.length > 0) {
          await hydratePayload(saved);
        }
      } catch {
        // Safe fallback to fresh workspace
      } finally {
        if (!cancelled) {
          hydrationReadyRef.current = true;
          setHydratingWorkspace(false);
        }
      }
    }
    void initLocalWorkspace();
    return () => {
      cancelled = true;
    };
  }, [hydratePayload]);

  const buildCurrentWorkspacePayload = useCallback((): PersistedWorkspacePayload => {
    return {
      version: 1,
      updatedAt: Date.now(),
      parsedSchema,
      tableCsvs: { ...tableCsvsRef.current },
      activeTable,
      activeTab: mapStudioTabToId(activeTab),
      dialect,
      visualsByTable,
      exploreByTable,
      diffState,
      mixState,
      queryLabState,
    };
  }, [
    parsedSchema,
    activeTable,
    activeTab,
    dialect,
    visualsByTable,
    exploreByTable,
    diffState,
    mixState,
    queryLabState,
  ]);

  // Debounced auto-save to IndexedDB whenever workspace data or any tab state changes
  useEffect(() => {
    if (!hydrationReadyRef.current) return;
    if (!parsedSchema || parsedSchema.tables.length === 0) return;

    const timer = window.setTimeout(() => {
      setSavingWorkspace(true);
      const payload = buildCurrentWorkspacePayload();
      void saveActiveWorkspace(payload)
        .then((bytes) => {
          setAutoSaveBytes(bytes);
          setLastSavedAt(Date.now());
        })
        .catch(() => {
          // Ignore quota errors silently (no console data leak)
        })
        .finally(() => {
          setSavingWorkspace(false);
        });
    }, 600);

    return () => window.clearTimeout(timer);
  }, [buildCurrentWorkspacePayload, parsedSchema, csvVersion]);

  const analyzedSchema = useMemo(
    () => (parsedSchema ? analyzeSchema(parsedSchema, nicknames) : null),
    [parsedSchema, nicknames],
  );

  // Keep activeTable valid whenever tables change
  useEffect(() => {
    if (!analyzedSchema || analyzedSchema.tables.length === 0) {
      setActiveTable('');
      return;
    }
    if (!analyzedSchema.tables.some((t) => t.name === activeTable)) {
      setActiveTable(pickDefaultDashboardTable(analyzedSchema));
    }
  }, [analyzedSchema, activeTable]);

  const canRunQueries =
    parsedSchema?.sourceKind === 'file-upload' || parsedSchema?.sourceKind === 'demo';
  const hasLoadedData = Boolean(parsedSchema && analyzedSchema && analyzedSchema.tables.length > 0);
  const tableCount = analyzedSchema?.tables.length || 0;

  const visibleTabs = useMemo<NavTabDef[]>(() => {
    if (!hasLoadedData) return [];
    if (!canRunQueries) {
      return [
        { id: 'mix', label: 'Schema Map', mobileLabel: 'Map', icon: Merge },
        { id: 'query', label: 'Query Lab', mobileLabel: 'SQL', icon: Terminal },
      ];
    }
    if (tableCount >= 2) {
      return [
        { id: 'explore', label: 'Explore', mobileLabel: 'Explore', icon: Table2 },
        { id: 'visuals', label: 'Visuals', mobileLabel: 'Charts', icon: BarChart3 },
        { id: 'diff', label: 'Diff', mobileLabel: 'Diff', icon: GitCompareArrows },
        { id: 'mix', label: 'Merge & Lookup', mobileLabel: 'Merge', icon: Merge },
        { id: 'query', label: 'Query Lab', mobileLabel: 'SQL', icon: Terminal },
      ];
    }
    return [
      { id: 'explore', label: 'Explore', mobileLabel: 'Explore', icon: Table2 },
      { id: 'visuals', label: 'Visuals', mobileLabel: 'Charts', icon: BarChart3 },
      { id: 'query', label: 'Query Lab', mobileLabel: 'SQL', icon: Terminal },
    ];
  }, [hasLoadedData, canRunQueries, tableCount]);

  useEffect(() => {
    if (!hasLoadedData) return;
    if (activeTab === 'welcome') return;
    if (!visibleTabs.some((t) => t.id === activeTab) && visibleTabs[0]) {
      setActiveTab(visibleTabs[0].id);
    }
  }, [hasLoadedData, activeTab, visibleTabs]);

  const handleTabSwitch = useCallback((tab: StudioTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Client-side SEO head synchronization (matches server/seoMeta.ts for SPA navigations)
  useEffect(() => {
    const ROUTE_SEO: Record<string, { title: string; description: string }> = {
      '/': {
        title: 'SchemaBrief — Private In-Browser Data & SQL Studio',
        description:
          'SchemaBrief profiles CSV & Excel files, runs Git-style diffs, blends tables without VLOOKUP, builds charts, and runs DuckDB SQL privately in your browser.',
      },
      '/csv-dashboard': {
        title: 'Private CSV & Excel Dashboard Builder | SchemaBrief',
        description:
          'Turn CSV, Excel, Parquet, or SQLite files into interactive cross-filtering charts, KPIs, and PNG/SVG/PDF reports in SchemaBrief with zero uploads.',
      },
      '/data-diff': {
        title: 'Browser-Local CSV & Excel Data Diff Tool | SchemaBrief',
        description:
          'Compare two spreadsheets or database tables side-by-side in SchemaBrief to spot added, removed, and modified cells with exact numeric deltas—100% locally.',
      },
      '/vlookup-online': {
        title: 'Merge Tables & Visual VLOOKUP Tool | SchemaBrief',
        description:
          'Merge CSV and Excel tables in SchemaBrief without fragile VLOOKUP formulas. Match across columns, prevent duplicate row multiplication, and fill #N/A gaps.',
      },
      '/ddl-visualizer': {
        title: 'SQL DDL & Schema Relationship Visualizer | SchemaBrief',
        description:
          'Map PostgreSQL, MySQL, SQL Server, Oracle, Snowflake, and DuckDB schemas visually in SchemaBrief. Infer foreign keys, detect shadow tables, and flag traps.',
      },
      '/text-to-sql': {
        title: 'Browser SQL IDE & Query Validator | SchemaBrief',
        description:
          'Write and execute DuckDB SQL locally in SchemaBrief over CSV, Excel, and Parquet files with visual query building, formatting, snippets, and safety checks.',
      },
    };

    const cleanPath = location.pathname.replace(/\/+$/, '') || '/';
    const meta = ROUTE_SEO[cleanPath] || ROUTE_SEO['/'];
    document.title = meta.title;

    const host = window.location.hostname.toLowerCase();
    const publicOrigin =
      host.includes('autoblogger-writes') || (host.endsWith('.run.app') && !host.includes('ais-dev-'))
        ? 'https://schemabrief.ai.studio'
        : window.location.origin;
    const canonicalUrl = `${publicOrigin}${cleanPath === '/' ? '/' : cleanPath}`;
    const ogImageUrl = `${publicOrigin}/og-card.svg`;
    const setMeta = (selector: string, attr: string, value: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute(attr, value);
    };
    setMeta('meta[name="description"]', 'content', meta.description);
    setMeta('meta[property="og:site_name"]', 'content', 'SchemaBrief');
    setMeta('meta[property="og:title"]', 'content', meta.title);
    setMeta('meta[property="og:description"]', 'content', meta.description);
    setMeta('meta[property="og:url"]', 'content', canonicalUrl);
    setMeta('meta[property="og:image"]', 'content', ogImageUrl);
    setMeta('meta[name="twitter:title"]', 'content', meta.title);
    setMeta('meta[name="twitter:description"]', 'content', meta.description);
    setMeta('meta[name="twitter:image"]', 'content', ogImageUrl);
    setMeta('link[rel="canonical"]', 'href', canonicalUrl);
  }, [location.pathname]);

  // Keyboard ergonomics: Escape closes overlays, Alt+1..5 switches visible workspace tabs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (snapshotsOpen) {
          setSnapshotsOpen(false);
          return;
        }
        if (loadModalOpen) {
          setLoadModalOpen(false);
          setPendingExcel(null);
          return;
        }
        if (sidebarOpen) {
          setSidebarOpen(false);
        }
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && visibleTabs.length > 0) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < visibleTabs.length) {
          e.preventDefault();
          handleTabSwitch(visibleTabs[idx].id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen, snapshotsOpen, loadModalOpen, sidebarOpen, visibleTabs, handleTabSwitch]);

  const openLoadModal = useCallback((append = false) => {
    setLoadModalAppendMode(append);
    setLoadModalOpen(true);
  }, []);

  const applyMultiTableJoinDetection = useCallback(async (schemaObj: ParsedSchema) => {
    if (schemaObj.tables.length < 2) return schemaObj;
    try {
      const { inferredFks } = await detectValueOverlapJoins(schemaObj.tables);
      if (inferredFks.size === 0) return schemaObj;
      const updatedTables = schemaObj.tables.map((t) => {
        const extra = inferredFks.get(t.name);
        if (!extra || extra.length === 0) return t;
        const mergedFks = [...t.foreignKeys];
        for (const fk of extra) {
          if (
            !mergedFks.some(
              (x) =>
                x.column.toLowerCase() === fk.column.toLowerCase() &&
                x.refTable.toLowerCase() === fk.refTable.toLowerCase(),
            )
          ) {
            mergedFks.push(fk);
          }
        }
        return { ...t, foreignKeys: mergedFks };
      });
      return { ...schemaObj, tables: updatedTables };
    } catch {
      return schemaObj;
    }
  }, []);

  // Opt-in 3-file sample pack loader
  const handleLoadSamplePack = useCallback(async () => {
    setLoadingFile(true);
    try {
      let loaded = await loadCommerceSamplePackIntoDuckDb();
      loaded = await applyMultiTableJoinDetection(loaded);
      await syncTablesToCsvCache(loaded.tables, true);
      setDdlText(loaded.rawText);
      setParsedSchema(loaded);
      setVisualsByTable({});
      setExploreByTable({});
      setDiffState(null);
      setMixState(null);
      setActiveTable('Q1_ORDERS');
      setLoadModalOpen(false);
      setActiveTab('explore');
      toast(
        'Loaded 3-file sample (Q1_ORDERS, Q2_ORDERS, CUSTOMERS) — auto-saved locally.',
        'success',
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to load sample pack.', 'error');
    } finally {
      setLoadingFile(false);
    }
  }, [applyMultiTableJoinDetection, syncTablesToCsvCache, toast]);

  const handleApplyDdl = useCallback(
    (raw: string) => {
      const parsed = parseSchemaInput(raw, 'SQL Schema', 'ddl');
      if (parsed.tables.length === 0) {
        toast(parsed.parseWarnings[0] || 'No CREATE TABLE definitions detected.', 'error');
        return;
      }
      tableCsvsRef.current = {};
      setCsvVersion((v) => v + 1);
      setDdlText(raw);
      setParsedSchema(parsed);
      setActiveTable(parsed.tables[0].name);
      setLoadModalOpen(false);
      setActiveTab('mix');
      toast(`Parsed ${parsed.tables.length} tables locally in your browser.`, 'success');
    },
    [toast],
  );

  const handleFilesSelected = useCallback(
    async (files: File[], append: boolean) => {
      if (files.length === 0) return;

      if (files.length === 1 && /\.(xlsx|xls)$/i.test(files[0].name)) {
        try {
          const info = await inspectExcelWorkbook(files[0]);
          if (info.sheetNames.length > 1) {
            setLoadModalAppendMode(append);
            setPendingExcel(info);
            setLoadModalOpen(true);
            return;
          }
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Unable to read Excel workbook.', 'error');
          return;
        }
      }

      setLoadingFile(true);
      try {
        let workingSchema: ParsedSchema | null = append && parsedSchema ? parsedSchema : null;
        let lastWasDdlOnly = false;

        for (const file of files) {
          const lower = file.name.toLowerCase();
          if (lower.endsWith('.sql') || lower.endsWith('.ddl') || lower.endsWith('.json')) {
            const text = await file.text();
            const parsed = parseSchemaInput(
              text,
              file.name,
              lower.endsWith('.json') ? 'catalog-json' : 'ddl',
            );
            if (parsed.tables.length > 0) {
              workingSchema = workingSchema ? mergeParsedSchemas(workingSchema, parsed) : parsed;
              lastWasDdlOnly = true;
            }
          } else {
            const loaded = await loadLocalFileIntoDuckDb(file);
            if (loaded.tables.length > 0) {
              workingSchema = workingSchema ? mergeParsedSchemas(workingSchema, loaded) : loaded;
              lastWasDdlOnly = false;
            }
          }
        }

        if (!workingSchema || workingSchema.tables.length === 0) {
          toast('No tables detected in the selected file(s).', 'error');
          return;
        }

        const isQueryable = workingSchema.sourceKind === 'file-upload';
        if (isQueryable) {
          workingSchema = await applyMultiTableJoinDetection(workingSchema);
          await syncTablesToCsvCache(workingSchema.tables, true);
        }

        setDdlText(workingSchema.rawText);
        setParsedSchema(workingSchema);
        if (!append) {
          setVisualsByTable({});
          setExploreByTable({});
          setDiffState(null);
          setMixState(null);
        }
        setActiveTable(workingSchema.tables[workingSchema.tables.length - 1].name);
        setLoadModalOpen(false);
        setActiveTab(lastWasDdlOnly && !isQueryable ? 'mix' : 'explore');

        const count = workingSchema.tables.length;
        toast(
          count >= 2 && isQueryable
            ? `Loaded ${count} tables locally — saved in browser IndexedDB.`
            : `Loaded ${count} table${count === 1 ? '' : 's'} locally into DuckDB-Wasm.`,
          'success',
        );
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Unable to load file locally.', 'error');
      } finally {
        setLoadingFile(false);
      }
    },
    [parsedSchema, applyMultiTableJoinDetection, syncTablesToCsvCache, toast],
  );

  const handleConfirmExcelSheets = useCallback(
    async (sheets: string[], append: boolean) => {
      if (!pendingExcel) return;
      setLoadingFile(true);
      try {
        const loaded = await loadExcelSheetsIntoDuckDb(pendingExcel.file, sheets);
        let merged = append && parsedSchema ? mergeParsedSchemas(parsedSchema, loaded) : loaded;
        merged = await applyMultiTableJoinDetection(merged);
        await syncTablesToCsvCache(merged.tables, true);

        setDdlText(merged.rawText);
        setParsedSchema(merged);
        if (!append) {
          setVisualsByTable({});
          setExploreByTable({});
          setDiffState(null);
          setMixState(null);
        }
        setActiveTable(loaded.tables[0]?.name || merged.tables[0]?.name || '');
        setPendingExcel(null);
        setLoadModalOpen(false);
        setActiveTab('explore');
        toast(
          `Loaded ${loaded.tables.length} Excel sheet${loaded.tables.length === 1 ? '' : 's'} locally.`,
          'success',
        );
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Failed to load Excel sheets.', 'error');
      } finally {
        setLoadingFile(false);
      }
    },
    [pendingExcel, parsedSchema, applyMultiTableJoinDetection, syncTablesToCsvCache, toast],
  );

  // Clear active workspace only (preserves named snapshots)
  const handleClearData = useCallback(async () => {
    const names = (parsedSchema?.tables || []).map((t) => t.name);
    if (names.length > 0) {
      await dropDuckDbTables(names);
    }
    await clearOriginalBaselines();
    await clearActiveWorkspaceOnly();
    tableCsvsRef.current = {};
    setParsedSchema(null);
    setDdlText('');
    setActiveTable('');
    setVisualsByTable({});
    setExploreByTable({});
    setDiffState(null);
    setMixState(null);
    setQueryLabState(null);
    setAutoSaveBytes(0);
    setLastSavedAt(null);
    setSidebarOpen(false);
    setActiveTab('welcome');
    toast('Active workspace cleared. Saved snapshots remain available.', 'success');
  }, [parsedSchema, toast]);

  // Wipe EVERYTHING stored in local browser (active workspace, snapshots, cache, preferences)
  const handleWipeAllLocalData = useCallback(async () => {
    const names = (parsedSchema?.tables || []).map((t) => t.name);
    if (names.length > 0) {
      await dropDuckDbTables(names);
    }
    await clearOriginalBaselines();
    await wipeAllLocalSchemaBriefData();
    tableCsvsRef.current = {};
    setParsedSchema(null);
    setDdlText('');
    setActiveTable('');
    setVisualsByTable({});
    setExploreByTable({});
    setDiffState(null);
    setMixState(null);
    setQueryLabState(null);
    setSnapshots([]);
    setAutoSaveBytes(0);
    setLastSavedAt(null);
    setDismissedTips(loadDismissedTabTips());
    setSidebarOpen(false);
    setActiveTab('welcome');
    toast('All local files, workspaces, and snapshots wiped from browser.', 'success');
  }, [parsedSchema, toast]);

  const handleRemoveTable = useCallback(
    async (tableName: string) => {
      if (!parsedSchema) return;
      try {
        if (canRunQueries) {
          await dropDuckDbTables([tableName]);
        }
        await clearOriginalBaselines(tableName);
      } catch {
        // Non-fatal
      }

      delete tableCsvsRef.current[tableName];
      setCsvVersion((v) => v + 1);

      const remaining = parsedSchema.tables.filter((t) => t.name !== tableName);
      if (remaining.length === 0) {
        await handleClearData();
        return;
      }

      setParsedSchema({ ...parsedSchema, tables: remaining });
      if (activeTable === tableName) {
        setActiveTable(remaining[0].name);
      }
      toast(`Removed ${tableName}.`, 'info');
    },
    [parsedSchema, canRunQueries, activeTable, handleClearData, toast],
  );

  // Immediately re-export mutated table (inline clean, undo, or formula column) into IndexedDB CSV cache
  const handleTableMutated = useCallback((updatedTable: ParsedTable, ddl: string) => {
    setParsedSchema((prev) => {
      if (!prev) return prev;
      const exists = prev.tables.some((t) => t.name === updatedTable.name);
      const nextTables = exists
        ? prev.tables.map((t) => (t.name === updatedTable.name ? updatedTable : t))
        : [...prev.tables, updatedTable];
      const tableBlockRegex = new RegExp(
        `CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?["\`]?${updatedTable.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["\`]?\\s*\\([\\s\\S]*?\\);`,
        'i',
      );
      const nextRawText = ddl
        ? tableBlockRegex.test(prev.rawText)
          ? prev.rawText.replace(tableBlockRegex, ddl)
          : `${prev.rawText}\n\n${ddl}`.trim()
        : prev.rawText;
      return {
        ...prev,
        tables: nextTables,
        rawText: nextRawText,
      };
    });
    void exportDuckDbTableCsv(updatedTable.name)
      .then((csv) => {
        if (csv) {
          tableCsvsRef.current[updatedTable.name] = csv;
          setCsvVersion((v) => v + 1);
        }
      })
      .catch(() => {
        // Non-fatal
      });
  }, []);

  // Immediately export saved VLOOKUP Live Table into IndexedDB CSV cache so it survives reloads!
  const handleBlendedTableCreated = useCallback((table: ParsedTable, ddl: string) => {
    setParsedSchema((prev) => {
      if (!prev) return prev;
      const filtered = prev.tables.filter(
        (t) => t.name.toUpperCase() !== table.name.toUpperCase(),
      );
      return {
        ...prev,
        tables: [...filtered, table],
        rawText: `${prev.rawText}\n\n${ddl}`.trim(),
      };
    });
    setActiveTable(table.name);
    void exportDuckDbTableCsv(table.name)
      .then((csv) => {
        if (csv) {
          tableCsvsRef.current[table.name] = csv;
          setCsvVersion((v) => v + 1);
        }
      })
      .catch(() => {
        // Non-fatal
      });
  }, []);

  const handleDerivedTableCreated = useCallback(
    (
      table: ParsedTable,
      ddl: string,
      opts?: { switchToTable?: boolean; unlockSandbox?: boolean; openDiffAgainst?: string },
    ) => {
      setParsedSchema((prev) => {
        if (!prev) return prev;
        const filtered = prev.tables.filter(
          (t) => t.name.toUpperCase() !== table.name.toUpperCase(),
        );
        return {
          ...prev,
          tables: [...filtered, table],
          rawText: `${prev.rawText}\n\n${ddl}`.trim(),
        };
      });

      if (opts?.unlockSandbox) {
        setExploreByTable((prev) => ({
          ...prev,
          [table.name]: {
            ...(prev[table.name] || {
              mode: 'grid',
              search: '',
              filters: [],
              sortDir: 'ASC',
              pageSize: 50,
              pivotRowDim: '',
              pivotColDim: '',
              pivotValCol: '',
              pivotAgg: 'SUM',
              pivotShowPct: false,
            }),
            sandboxUnlocked: true,
          },
        }));
      }

      if (opts?.switchToTable) {
        setActiveTable(table.name);
      }

      if (opts?.openDiffAgainst) {
        setDiffState({
          tableAName: table.name,
          tableBName: opts.openDiffAgainst,
          keyColA: table.primaryKeys[0] || '',
          keyColB: table.primaryKeys[0] || '',
          normalizeKey: true,
          statusFilter: 'discrepancies',
        });
        handleTabSwitch('diff');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }

      void exportDuckDbTableCsv(table.name)
        .then((csv) => {
          if (csv) {
            tableCsvsRef.current[table.name] = csv;
            setCsvVersion((v) => v + 1);
          }
        })
        .catch(() => {
          // Non-fatal
        });
    },
    [handleTabSwitch],
  );

  // Named Local Snapshots handlers
  const handleCreateSnapshot = useCallback(
    async (name: string) => {
      if (!parsedSchema || parsedSchema.tables.length === 0) return;
      const payload = buildCurrentWorkspacePayload();
      await createNamedSnapshot(name, payload);
      const updated = await listNamedSnapshots();
      setSnapshots(updated);
      toast(`Saved local snapshot "${name}".`, 'success');
    },
    [parsedSchema, buildCurrentWorkspacePayload, toast],
  );

  const handleRestoreSnapshot = useCallback(
    async (id: string) => {
      const record = await loadNamedSnapshot(id);
      if (!record) {
        toast('Snapshot not found.', 'error');
        return;
      }
      await hydratePayload(record.payload);
      toast(`Restored snapshot "${record.name}".`, 'success');
    },
    [hydratePayload, toast],
  );

  const handleRenameSnapshot = useCallback(
    async (id: string, nextName: string) => {
      await renameNamedSnapshot(id, nextName);
      const updated = await listNamedSnapshots();
      setSnapshots(updated);
      toast('Renamed snapshot.', 'info');
    },
    [toast],
  );

  const handleDeleteSnapshot = useCallback(
    async (id: string) => {
      await deleteNamedSnapshot(id);
      const updated = await listNamedSnapshots();
      setSnapshots(updated);
      toast('Deleted snapshot.', 'info');
    },
    [toast],
  );

  const handleQuickChartColumn = useCallback((tableName: string, colName: string) => {
    setActiveTable(tableName);
    setQuickChartRequest({ table: tableName, column: colName, nonce: Date.now() });
    setActiveTab('visuals');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenSqlInLab = useCallback((sql: string) => {
    setInjectedSql({ sql, nonce: Date.now() });
    setActiveTab('query');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleByokChange = useCallback((patch: Partial<ByokConfig>) => {
    setByok((prev) => {
      const next = { ...prev, ...patch };
      saveByokConfig(next);
      return next;
    });
  }, []);

  const handleResetNicknames = useCallback(() => {
    const empty: UserNicknames = { tables: {}, columns: {} };
    saveUserNicknames(empty);
    setNicknames(empty);
    toast('Reset column labels.', 'success');
  }, [toast]);

  const handleDismissTabTip = useCallback((tabId: StudioTabId) => {
    setDismissedTips((prev) => {
      const next = { ...prev, [tabId]: true };
      saveDismissedTabTips(next);
      return next;
    });
  }, []);

  const handleRestoreTabGuides = useCallback(() => {
    const reset: Record<StudioTabId, boolean> = {
      explore: false,
      visuals: false,
      diff: false,
      mix: false,
      sql: false,
    };
    saveDismissedTabTips(reset);
    setDismissedTips(reset);
    toast('Restored all tab guides.', 'info');
  }, [toast]);

  const handlePersistExploreTable = useCallback(
    (tableName: string, state: PersistedTableExploreState) => {
      setExploreByTable((prev) => {
        if (JSON.stringify(prev[tableName]) === JSON.stringify(state)) return prev;
        return { ...prev, [tableName]: state };
      });
    },
    [],
  );

  const handlePersistVisualsTable = useCallback(
    (tableName: string, state: PersistedTableVisualState) => {
      setVisualsByTable((prev) => {
        if (JSON.stringify(prev[tableName]) === JSON.stringify(state)) return prev;
        return { ...prev, [tableName]: state };
      });
    },
    [],
  );

  const handlePersistDiffState = useCallback((state: PersistedDiffState) => {
    setDiffState((prev) => (JSON.stringify(prev) === JSON.stringify(state) ? prev : state));
  }, []);

  const handlePersistMixState = useCallback((state: PersistedMixState) => {
    setMixState((prev) => (JSON.stringify(prev) === JSON.stringify(state) ? prev : state));
  }, []);

  const handlePersistQueryLabState = useCallback((state: PersistedQueryLabState) => {
    setQueryLabState((prev) => (JSON.stringify(prev) === JSON.stringify(state) ? prev : state));
  }, []);

  const showWorkspace = hasLoadedData && activeTab !== 'welcome';
  const currentTabId = mapStudioTabToId(activeTab);
  const currentExplainer = TAB_EXPLAINERS[currentTabId];

  return (
    <div className="min-h-screen overflow-x-clip bg-[var(--bg)] text-[var(--fg)] flex flex-col">
      {/* FIXED 3-ZONE FULL-WIDTH STUDIO HEADER — Logo & right actions NEVER shift horizontally */}
      <header className="sticky top-0 z-30 h-14 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-xs">
        <div className="h-full w-full px-3 sm:px-6 grid grid-cols-[auto_1fr_auto] items-center gap-2 sm:gap-3">
          {/* Left Zone: Anchored Brand Mark & Wordmark */}
          <button
            type="button"
            onClick={() => handleTabSwitch('welcome')}
            className="cursor-pointer inline-flex items-center gap-2 sm:gap-2.5 whitespace-nowrap shrink-0"
          >
            <SchemaBriefLogo size={26} />
            <span className="text-[15px] sm:text-[16px] font-bold tracking-tight text-[var(--fg)]">
              SchemaBrief
            </span>
          </button>

          {/* Center Zone: Anchored Desktop Workspace Tabs (never shifts logo or right bar) */}
          <div className="h-full flex items-center justify-center min-w-0">
            {hasLoadedData && (
              <nav
                aria-label="Workspace modes"
                className="hidden md:flex items-center h-full gap-5 lg:gap-7 overflow-x-auto no-scrollbar"
              >
                {visibleTabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleTabSwitch(tab.id)}
                      className={`cursor-pointer relative h-full inline-flex items-center gap-1.5 text-[13.5px] whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'text-[var(--fg)] font-semibold'
                          : 'text-[var(--muted)] hover:text-[var(--fg)]'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 ${active ? 'text-[var(--accent-text)]' : ''}`} />
                      <span>{tab.label}</span>
                      {active && (
                        <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[var(--accent)]" />
                      )}
                    </button>
                  );
                })}
              </nav>
            )}
          </div>

          {/* Right Action Zone */}
          <div className="flex items-center justify-end gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSnapshotsOpen(true)}
              title="Local auto-save, named snapshots & clear cache"
              aria-label="Local workspace and snapshots"
              className="cursor-pointer h-9 w-9 sm:w-auto sm:px-2.5 justify-center rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[12px] font-medium text-[var(--fg)] hover:border-[var(--accent)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {savingWorkspace ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
              ) : (
                <HardDrive className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              )}
              <span className="hidden lg:inline">
                {snapshots.length > 0 ? `Snapshots (${snapshots.length})` : 'Local Save'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => openLoadModal(hasLoadedData)}
              className="cursor-pointer h-9 px-2.5 sm:px-3.5 rounded-lg bg-[var(--accent)] text-white text-[12px] sm:text-[13px] font-semibold hover:brightness-105 inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0"
            >
              {hasLoadedData ? <Plus className="w-3.5 h-3.5" /> : <Upload className="w-3.5 h-3.5" />}
              <span className="sm:hidden">{hasLoadedData ? 'Add' : 'Load'}</span>
              <span className="hidden sm:inline">
                {hasLoadedData ? 'Add File / DB' : 'Load Data'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="Dialect, BYOK & workspace settings"
              aria-label="Open settings"
              className="cursor-pointer h-9 w-8 sm:w-9 inline-flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-alt)]"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              title={dark ? 'Switch to light theme' : 'Switch to dark theme'}
              aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="cursor-pointer h-9 w-8 sm:w-9 inline-flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-alt)]"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      {hydratingWorkspace ? (
        <main className="flex-1 w-full flex items-center justify-center p-12">
          <div className="inline-flex items-center gap-2.5 text-[13.5px] text-[var(--muted)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
            <span>Restoring local workspace from browser storage…</span>
          </div>
        </main>
      ) : !showWorkspace || !analyzedSchema ? (
        <main className="flex-1 w-full page-fade">
          <WelcomeLanding
            hasLoadedData={hasLoadedData}
            loadedSourceName={parsedSchema?.sourceName}
            loadedTableCount={tableCount}
            canRunQueries={canRunQueries}
            loadingFile={loadingFile}
            onFilesSelected={(files) => void handleFilesSelected(files, false)}
            onApplyDdl={handleApplyDdl}
            onLoadSamplePack={() => void handleLoadSamplePack()}
            onNavigateTab={handleTabSwitch}
            onClearData={() => void handleClearData()}
          />
        </main>
      ) : (
        <div className="flex-1 flex w-full min-h-0 relative">
          {/* Desktop Collapsible Data Catalog Rail */}
          {sidebarOpen && (
            <div className="drawer-in-left hidden lg:block sticky top-14 h-[calc(100vh-3.5rem)] shrink-0">
              <Suspense fallback={<div className="w-64 h-full border-r border-[var(--border)] bg-[var(--surface)]" />}>
                <LazyDataCatalogSidebar
                  schema={analyzedSchema}
                  activeTable={activeTable}
                  onSelectTable={(tn) => setActiveTable(tn)}
                  onAddFile={() => openLoadModal(true)}
                  onRemoveTable={(tn) => void handleRemoveTable(tn)}
                  onClose={() => setSidebarOpen(false)}
                />
              </Suspense>
            </div>
          )}

          {/* Mobile/Tablet Slide-Over Data Catalog Drawer */}
          {sidebarOpen && (
            <div className="lg:hidden fixed inset-0 z-[100] flex">
              <div
                className="modal-backdrop fixed inset-0 bg-black/50 backdrop-blur-[1px]"
                onClick={() => setSidebarOpen(false)}
                aria-hidden="true"
              />
              <div className="drawer-in-left relative z-10 h-full max-w-[85vw] bg-[var(--surface)] shadow-xl flex flex-col">
                <Suspense fallback={<div className="w-64 h-full bg-[var(--surface)]" />}>
                  <LazyDataCatalogSidebar
                    schema={analyzedSchema}
                    activeTable={activeTable}
                    onSelectTable={(tn) => {
                      setActiveTable(tn);
                      setSidebarOpen(false);
                    }}
                    onAddFile={() => {
                      setSidebarOpen(false);
                      openLoadModal(true);
                    }}
                    onRemoveTable={(tn) => void handleRemoveTable(tn)}
                    onClose={() => setSidebarOpen(false)}
                  />
                </Suspense>
              </div>
            </div>
          )}

          {/* Full-Width Studio Canvas */}
          <main className="flex-1 min-w-0 w-full px-3 sm:px-6 lg:px-7 py-3 sm:py-5 space-y-3.5 sm:space-y-4 page-fade">
            {/* Compact Workspace Context Strip */}
            <div className="pb-3 border-b border-[var(--border)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setSidebarOpen((v) => !v)}
                  className={`cursor-pointer inline-flex h-9 items-center gap-1.5 px-3 rounded-lg border text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                    sidebarOpen
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--fg)] hover:border-[var(--accent)]'
                  }`}
                >
                  {sidebarOpen ? (
                    <PanelLeftClose className="w-3.5 h-3.5" />
                  ) : (
                    <PanelLeftOpen className="w-3.5 h-3.5" />
                  )}
                  <span>Catalog ({tableCount})</span>
                </button>

                <div className="text-[12.5px] text-[var(--muted)] truncate">
                  <span className="font-medium text-[var(--fg)]">{parsedSchema?.sourceName}</span>
                  {canRunQueries && tableCount === 1 && (
                    <button
                      type="button"
                      onClick={() => openLoadModal(true)}
                      className="cursor-pointer hidden sm:inline ml-2 text-[12px] text-[var(--accent-text)] hover:underline"
                    >
                      + Add 2nd file to unlock Diff &amp; Lookup
                    </button>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleClearData()}
                aria-label="Clear active workspace"
                className="cursor-pointer inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[12px] text-[var(--muted)] hover:text-rose-600 dark:hover:text-rose-400 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </div>

            {/* Dismissible Per-Tab Brief Explainer Banner */}
            {currentExplainer && (
              <TabExplainerBanner
                title={currentExplainer.title}
                description={currentExplainer.description}
                dismissed={dismissedTips[currentTabId]}
                onDismiss={() => handleDismissTabTip(currentTabId)}
              />
            )}

            {/* Active Studio Workspace View (code-split per tab with smooth compositor enter) */}
            <div key={activeTab} className="panel-enter">
              <Suspense
                fallback={
                  <div className="min-h-[340px] flex items-center justify-center">
                    <div className="inline-flex items-center gap-2 text-[13px] text-[var(--muted)]">
                      <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
                      <span>Loading studio module…</span>
                    </div>
                  </div>
                }
              >
                {activeTab === 'explore' && canRunQueries && (
                  <LazyExploreView
                    schema={analyzedSchema}
                    activeTable={activeTable}
                    persistedByTable={exploreByTable}
                    onPersistTableState={handlePersistExploreTable}
                    onSelectTable={setActiveTable}
                    onTableMutated={handleTableMutated}
                    onDerivedTableCreated={handleDerivedTableCreated}
                    onQuickChartColumn={handleQuickChartColumn}
                    onToast={toast}
                  />
                )}

                {activeTab === 'visuals' && canRunQueries && (
                  <LazyVisualsStudioView
                    schema={analyzedSchema}
                    activeTable={activeTable}
                    persistedByTable={visualsByTable}
                    onPersistTableState={handlePersistVisualsTable}
                    onSelectTable={setActiveTable}
                    quickChartRequest={quickChartRequest}
                    onToast={toast}
                  />
                )}

                {activeTab === 'diff' && canRunQueries && (
                  <LazyCompareDiffView
                    schema={analyzedSchema}
                    persistedState={diffState}
                    onPersistState={handlePersistDiffState}
                    onAddFile={() => openLoadModal(true)}
                    onToast={toast}
                  />
                )}

                {activeTab === 'mix' && (
                  <LazyMixMatchView
                    schema={analyzedSchema}
                    dark={dark}
                    canRunQueries={canRunQueries}
                    persistedState={mixState}
                    onPersistState={handlePersistMixState}
                    onAddFile={() => openLoadModal(true)}
                    onBlendedTableCreated={handleBlendedTableCreated}
                    onOpenSqlInLab={handleOpenSqlInLab}
                    onExploreTable={(tableName) => {
                      setActiveTable(tableName);
                      handleTabSwitch('explore');
                    }}
                    onChartTable={(tableName) => {
                      setActiveTable(tableName);
                      handleTabSwitch('visuals');
                    }}
                    onDiffTable={(tableName) => {
                      setActiveTable(tableName);
                      handleTabSwitch('diff');
                    }}
                    onToast={toast}
                  />
                )}

                {activeTab === 'query' && (
                  <LazyQueryLabView
                    schema={analyzedSchema}
                    activeTable={activeTable}
                    dialect={dialect}
                    canRunQueries={canRunQueries}
                    byok={byok}
                    injectedSql={injectedSql}
                    persistedState={queryLabState}
                    onPersistState={handlePersistQueryLabState}
                    onDialectChange={setDialect}
                    onOpenSettings={() => setSettingsOpen(true)}
                    onToast={toast}
                  />
                )}
              </Suspense>
            </div>
          </main>
        </div>
      )}

      {/* Full-Width Minimal Footer with Crawlable Tool Links */}
      <footer
        className={`border-t border-[var(--border)] bg-[var(--surface)] ${
          hasLoadedData ? 'pb-20 md:pb-0' : 'pb-0'
        }`}
      >
        <div className="w-full px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[12px] text-[var(--muted)]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold text-[var(--fg)]">SchemaBrief</span>
            <span aria-hidden="true">·</span>
            <span>Browser-local DuckDB-Wasm workbench · zero files uploaded</span>
          </div>

          <nav aria-label="Tool routes" className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <Link
              to="/csv-dashboard"
              onClick={() => hasLoadedData && handleTabSwitch('visuals')}
              className="text-[var(--muted)] hover:text-[var(--fg)] transition-colors whitespace-nowrap"
            >
              CSV Dashboard
            </Link>
            <Link
              to="/data-diff"
              onClick={() => hasLoadedData && tableCount >= 2 && handleTabSwitch('diff')}
              className="text-[var(--muted)] hover:text-[var(--fg)] transition-colors whitespace-nowrap"
            >
              Data Diff
            </Link>
            <Link
              to="/vlookup-online"
              onClick={() => hasLoadedData && tableCount >= 2 && handleTabSwitch('mix')}
              className="text-[var(--muted)] hover:text-[var(--fg)] transition-colors whitespace-nowrap"
            >
              Merge &amp; VLOOKUP
            </Link>
            <Link
              to="/ddl-visualizer"
              onClick={() => hasLoadedData && handleTabSwitch('mix')}
              className="text-[var(--muted)] hover:text-[var(--fg)] transition-colors whitespace-nowrap"
            >
              Schema Map
            </Link>
            <Link
              to="/text-to-sql"
              onClick={() => hasLoadedData && handleTabSwitch('query')}
              className="text-[var(--muted)] hover:text-[var(--fg)] transition-colors whitespace-nowrap"
            >
              SQL Lab
            </Link>
            <span aria-hidden="true" className="text-[var(--border-strong)]">
              |
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              className="cursor-pointer text-[var(--muted)] hover:text-[var(--fg)] transition-colors whitespace-nowrap"
            >
              {dark ? 'Light theme' : 'Dark theme'}
            </button>
          </nav>
        </div>
      </footer>

      {/* Mobile Bottom Navigation (<768px) */}
      {hasLoadedData && visibleTabs.length > 0 && (
        <nav
          aria-label="Mobile workspace navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md pb-safe"
        >
          <div
            className="grid h-[58px]"
            style={{ gridTemplateColumns: `repeat(${visibleTabs.length}, minmax(0, 1fr))` }}
          >
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleTabSwitch(tab.id)}
                  className={`cursor-pointer flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors ${
                    active ? 'text-[var(--accent-text)] font-semibold' : 'text-[var(--muted)]'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" />
                  <span className="text-[10.5px] leading-none tracking-tight">
                    {tab.mobileLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Multi-File / Excel Sheet Picker / DDL Modal */}
      {loadModalOpen && (
        <Suspense fallback={null}>
          <LazyLoadDataModal
            open={loadModalOpen}
            onClose={() => {
              setLoadModalOpen(false);
              setPendingExcel(null);
            }}
            ddlText={ddlText}
            dialect={dialect}
            loadingFile={loadingFile}
            initialAppendMode={loadModalAppendMode}
            hasExistingTables={hasLoadedData}
            pendingExcel={pendingExcel}
            onConfirmExcelSheets={(sheets, append) => void handleConfirmExcelSheets(sheets, append)}
            onCancelExcel={() => setPendingExcel(null)}
            onFilesSelected={(files, append) => void handleFilesSelected(files, append)}
            onApplyDdl={handleApplyDdl}
            onLoadDemo={() => void handleLoadSamplePack()}
          />
        </Suspense>
      )}

      {/* Local Auto-Save, Named Snapshots & Wipe Cache Modal */}
      {snapshotsOpen && (
        <Suspense fallback={null}>
          <LazyLocalSnapshotsPopover
            open={snapshotsOpen}
            onClose={() => setSnapshotsOpen(false)}
            hasWorkspace={hasLoadedData}
            autoSaveBytes={autoSaveBytes}
            lastSavedAt={lastSavedAt}
            saving={savingWorkspace}
            snapshots={snapshots}
            onCreateSnapshot={handleCreateSnapshot}
            onRestoreSnapshot={handleRestoreSnapshot}
            onRenameSnapshot={handleRenameSnapshot}
            onDeleteSnapshot={handleDeleteSnapshot}
            onWipeAllLocalData={handleWipeAllLocalData}
          />
        </Suspense>
      )}

      {/* Settings Slide-Over Drawer */}
      {settingsOpen && (
        <Suspense fallback={null}>
          <LazySettingsDrawer
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            dialect={dialect}
            onDialectChange={setDialect}
            byok={byok}
            onByokChange={handleByokChange}
            ddlText={ddlText}
            onResetNicknames={handleResetNicknames}
            onRestoreTabGuides={handleRestoreTabGuides}
            onOpenSnapshots={() => setSnapshotsOpen(true)}
          />
        </Suspense>
      )}
    </div>
  );
}
