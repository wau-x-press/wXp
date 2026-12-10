import { kv } from '@/platform/kv';
import { getErrorLogForExport } from './notificationStore';
import { onStorageError } from './platform/kv';
import { stampSchema } from './platform/schema';
import { getDescriptionLibrary } from './descriptionLibrary';
import { getSearchPriority } from './lib/searchPriority';
import { getCalcData } from './lib/calcStore';
import { getSearchHistory } from './lib/searchHistory';
import { getConfirmedLinks } from './myLinks';
import { AppState, SavedProject, InvoiceData, RentInvoiceData, CoverPageData, PosterData, PhotoIdData, TitleBlockData, TransmittalData, rebuildMaterials, inferMaterialGroup, Material, VersionEntry, BOQTemplate, Category, defaultDraftSettings, defaultDrawingSettings, resolveCoverSettings } from './types';
import { getDefaultCategories } from './data/defaults';
import { applyNoteRemovals, applyRemovals, getTombstones, idsOf, mergeDatabase, mergeTombstones, newNotes, saveTombstones, takeIgnoreDeletions, peekIgnoreDeletions, type IdSnapshot, type MergeReport } from './platform/rollover';
import { toSaveFile } from './platform/saveFile';
import { getBusiness, saveBusiness } from './business/store';
import { mergeBusiness } from './business/model';
import { capChangeLog } from './lib/changeLog';

const STORAGE_KEY = 'wxp_session_v3a';
const PROJECTS_KEY = 'wxp_projects_v3a';
const OLD_STORAGE_KEY = 'wxp_session_v2';
const OLD_PROJECTS_KEY = 'wxp_projects_v2';

/** Generate default materials extracted from the BOQ categories, grouped by material type */
function getDefaultMaterials(): Material[] {
  const cats = getDefaultCategories();
  const seen = new Map<string, Material>();

  for (const cat of cats) {
    for (const item of cat.items) {
      const desc = item.description;
      const key = desc.toLowerCase().trim();
      if (!key || key === 'custom item' || key === '-') continue;
      if (seen.has(key)) continue;

      const group = inferMaterialGroup(desc);
      seen.set(key, {
        id: `mat_default_${seen.size}`,
        name: desc,
        group,
        unit: item.unit,
        weight: 0,
        descriptionAliases: [{ id: `da_default_${seen.size}`, label: desc, useCount: 0 }],
        sizeAliases: item.size ? [{ id: `sa_default_${seen.size}`, label: item.size, useCount: 0 }] : [],
        priceEntryIds: [],
        defaultSize: item.size || '',
        defaultRate: item.rate,
      });
    }
  }

  return Array.from(seen.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export function defaultInvoice(): InvoiceData {
  return {
    companyName: 'wXp',
    companyAddress: '',
    companyPhone: '',
    companyEmail: '',
    invoiceNo: 'INV-001',
    invoiceDate: new Date().toISOString().slice(0, 10),
    lineItems: [
      { id: 'inv1', description: 'Architectural Drawings', percentage: 2.5, amount: 0 },
      { id: 'inv2', description: '3D Visualisations', percentage: 1.5, amount: 0 },
      { id: 'inv3', description: 'Structural Drawings', percentage: 1.0, amount: 0 },
      { id: 'inv4', description: 'Consultation & Site Visits', percentage: 1.5, amount: 0 },
      { id: 'inv5', description: 'Document Preparation', percentage: 0.5, amount: 0 },
    ],
    notes: 'Payment due within 14 days of invoice date.\nThis is a package deal inclusive of all documents, drawings, 3D sketches, and consultation.',
    useDefaultBranding: true,
    customLogoUrl: '',
    accountName: '',
    accountNumber: '',
    bankName: '',
    bankBranch: '',
    gstEnabled: false,
    percentageBase: 'project',
    showPayments: false,
    paymentsReceived: [],
    signature: '',
    useDigitalSignature: false,
  };
}

export function defaultCoverPage(): CoverPageData {
  return {
    companyName: 'wXp',
    logoUrl: '',
    projectDescription: '',
    renderImageUrl: '',
    contactPhone: '',
    contactEmail: '',
    contactAddress: '',
    signature: '',
    useDigitalSignature: false,
  };
}

export function defaultPhotoId(): PhotoIdData {
  return {
    photos: [],
    slots: Array(9).fill(null),
    selectedPhotoIndex: null,
  };
}

export function defaultPoster(): PosterData {
  return {
    companyName: 'wXp',
    tagline: 'BUILDING & CIVIL WORKS\nPLAN. DESIGN & CONSTRUCT',
    headline: '3 BEDROOM\nLOW SET HOME DESIGN',
    subtitle: 'Stylish. Functional. Built for Modern Living.',
    highlightCallout: 'COMPACT.\nCOMFORTABLE.\nBUILT TO LAST.',
    featureBadges: ['LOW MAINTENANCE', 'ENERGY EFFICIENT', 'IDEAL FOR FAMILIES'],
    floorPlanUrl: '',
    services: [
      { id: 'svc1', title: 'Smart & Functional Layout', description: 'Optimised floor plans for modern living' },
      { id: 'svc2', title: 'Quality Materials & Finishes', description: 'Durable, low-maintenance construction' },
      { id: 'svc3', title: 'Ideal for Families', description: 'Spacious rooms and open-plan living' },
      { id: 'svc4', title: 'Plan, Design & Construct', description: 'Full service from concept to completion' },
    ],
    contactPhone: '',
    contactEmail: '',
    contactAddress: '',
    contactWhatsapp: '',
    logoUrl: '',
    galleryImages: [],
  };
}

export function defaultTitleBlock(): TitleBlockData {
  return {
    designedBy: '',
    drawnBy: '',
    checkedBy: '',
    projectName: '',
    drawingTitle: '',
    jobNo: '',
    sheetNo: '',
    issue: 'A',
    client: '',
    date: new Date().toISOString().slice(0, 10),
    scale: '1:100',
    companyName: 'wXp',
    companyLogoUrl: '',
  };
}

export function defaultTransmittal(): TransmittalData {
  return {
    to: '',
    from: '',
    purpose: 'For Construction',
    date: new Date().toISOString().slice(0, 10),
    notes: '',
    projectRef: '',
  };
}

export function defaultRentInvoice(): RentInvoiceData {
  return {
    billFromName: '',
    billFromAddress: '',
    billFromContact: '',
    billFromEmail: '',
    billFromWhatsApp: '',
    billToName: '',
    billToAddress: '',
    invoiceNo: '0001',
    invoiceDate: new Date().toISOString().slice(0, 10),
    dueDate: '',
    reference: '',
    lineItems: [
      { id: 'ri1', description: 'Rent for the month', comments: '', fee: 0, total: 0 },
    ],
    payeeName: '',
    accountNumber: '',
    bankName: '',
    amountDue: 0,
    notes: '',
    footerTagline: 'Thank you for your business!',
    signature: '',
    useDigitalSignature: false,
    exportFileName: '',
  };
}

export function migrateState(s: AppState, fallbackData?: any): AppState {
  if (!s.invoice) s.invoice = defaultInvoice();
  if (!s.invoice.lineItems) s.invoice.lineItems = defaultInvoice().lineItems;
  if (s.invoice.useDefaultBranding === undefined) s.invoice.useDefaultBranding = true;
  if (s.invoice.customLogoUrl === undefined) s.invoice.customLogoUrl = '';
  if (s.invoice.accountName === undefined) s.invoice.accountName = '';
  if (s.invoice.accountNumber === undefined) s.invoice.accountNumber = '';
  if (s.invoice.bankName === undefined) s.invoice.bankName = '';
  if (s.invoice.bankBranch === undefined) s.invoice.bankBranch = '';
  if (s.invoice.gstEnabled === undefined) s.invoice.gstEnabled = false;
  if (s.invoice.percentageBase === undefined) s.invoice.percentageBase = 'project';
  if (s.showQuoteReferences === undefined) s.showQuoteReferences = false;
  if (!s.quoteReferences) s.quoteReferences = [];
  if (!s.timberCutOverrides) s.timberCutOverrides = {};
  if (!s.priceDatabase) s.priceDatabase = [];
  if (!Array.isArray(s.materials)) s.materials = [];
  if (!s.recycleBin) s.recycleBin = [];
  if (!s.materialRecycleBin) s.materialRecycleBin = [];
  if (!s.supplierQuotes) s.supplierQuotes = [];
  // Migrate price entries to include new fields
  s.priceDatabase.forEach((p: any) => {
    if (p.isEstimate === undefined) p.isEstimate = false;
    if (!p.aliases) p.aliases = [];
  });

  // Build versions migration
  if (!s.buildVersions) s.buildVersions = [];
  if (s.activeVersionId === undefined) s.activeVersionId = null;

  // Migrate mobileTab from v2 'estimate' to v3a 'boq'
  if ((s.mobileTab as string) === 'estimate') s.mobileTab = 'boq';
  if (!['overview', 'setup', 'boq', 'takeoff', 'formulas', 'timber', 'invoice', 'rentInvoice', 'prices', 'cover', 'drawings', 'poster', 'photoId', '3dDraft', 'compare', 'dashboard'].includes(s.mobileTab)) s.mobileTab = 'setup';

  // Migrate viewMode — accept 'laptop' as valid
  if (!['desktop', 'laptop', 'mobile'].includes(s.viewMode)) s.viewMode = 'desktop';

  // Guard missing project
  if (!s.project || typeof s.project !== 'object') {
    s.project = { name: '', location: '', client: '', contractor: '', date: new Date().toISOString().slice(0, 10), referenceNo: '' };
  }

  // Guard missing dimensions
  if (!s.dimensions || typeof s.dimensions !== 'object') {
    s.dimensions = { mode: 'simple', length: 12, width: 6, height: 2.4, partitionLM: 9, walls: [] };
  }
  if (!s.dimensions.mode) s.dimensions.mode = 'simple';
  if (!Array.isArray(s.dimensions.walls)) s.dimensions.walls = [];
  if (!Array.isArray(s.openings)) s.openings = [];
  if (!s.costToggles || typeof s.costToggles !== 'object') {
    s.costToggles = { labour: true, labourRate: 28, freight: true, freightRate: 15, wallLinings: true, roofing: true };
  }
  if (!s.cladding || typeof s.cladding !== 'object') {
    s.cladding = { interior: 'GYPS', exterior: 'EIFS' };
  }

  // Guard missing/invalid categories — try fallback sources before defaulting
  if (!Array.isArray(s.categories) || s.categories.length === 0) {
    const fb = fallbackData?.categories ?? fallbackData?.session?.categories;
    if (Array.isArray(fb) && fb.length > 0) {
      s.categories = fb;
    } else {
      // Try to find categories from the most recent project in the backup
      const projects = fallbackData?.projects;
      let foundFromProject = false;
      if (Array.isArray(projects)) {
        const sorted = [...projects].sort((a: any, b: any) => {
          const ta = a.savedAt || a.updatedAt || '';
          const tb = b.savedAt || b.updatedAt || '';
          return tb.localeCompare(ta);
        });
        for (const p of sorted) {
          if (p.state?.categories && Array.isArray(p.state.categories) && p.state.categories.length > 0) {
            s.categories = p.state.categories;
            foundFromProject = true;
            break;
          }
        }
      }
      if (!foundFromProject) {
        s.categories = getDefaultCategories();
        (s as any)._categoriesFallback = true;
      }
    }
  }

  // Migrate items
  s.categories.forEach(cat => {
    cat.items.forEach(it => {
      if (it.displayNo === undefined) it.displayNo = it.itemNo;
      if (it.locked === undefined) it.locked = false;
      if (it.overrides) {
        if ('enabled' in it.overrides) delete it.overrides.enabled;
      }
    });
  });

  // Materials migration (from old materialGroups to new materials)
  if (!s.materials) {
    // Migrate from old materialGroups if they exist
    const oldGroups = (s as any).materialGroups;
    if (oldGroups && Array.isArray(oldGroups) && oldGroups.length > 0) {
      s.materials = oldGroups.map((g: any) => ({
        id: g.id,
        name: g.displaySize || 'Unnamed Material',
        group: inferMaterialGroup(g.displaySize || ''),
        unit: 'ea',
        weight: 0,
        descriptionAliases: (g.descriptions || []).map((d: any) => ({
          id: d.id,
          label: d.label,
          useCount: 0,
        })),
        sizeAliases: [
          ...(g.sizes || []).map((sz: any) => ({ id: sz.id, label: sz.label, useCount: 0 })),
          ...(g.lengths || []).map((l: any) => ({ id: l.id, label: l.label, useCount: 0 })),
        ],
        priceEntryIds: g.priceEntryIds || [],
        defaultSize: '',
        defaultRate: 0,
      }));
    } else {
      s.materials = getDefaultMaterials();
    }
    delete (s as any).materialGroups;
  }
  // Quotation system migration

  // Drawing register migration
  if (!s.drawingRegister) s.drawingRegister = [];
  if (!s.coverPage) s.coverPage = defaultCoverPage();
  // Cover page signature migration
  if (s.coverPage.signature === undefined) s.coverPage.signature = '';
  if (s.coverPage.useDigitalSignature === undefined) s.coverPage.useDigitalSignature = false;
  // v3.23 cover settings (layout, orientation, show/hide, render placement)
  s.coverPage.coverSettings = resolveCoverSettings(s.coverPage);
  if (!s.titleBlock) s.titleBlock = defaultTitleBlock();
  if (!s.paperSize) s.paperSize = 'A4';
  if (!s.transmittal) s.transmittal = defaultTransmittal();
  if (!s.rentInvoice) s.rentInvoice = defaultRentInvoice();
  // Rent invoice new fields migration
  if (s.rentInvoice.billFromEmail === undefined) s.rentInvoice.billFromEmail = '';
  if (s.rentInvoice.billFromWhatsApp === undefined) s.rentInvoice.billFromWhatsApp = '';
  if (s.rentInvoice.footerTagline === undefined) s.rentInvoice.footerTagline = 'Thank you for your business!';
  if (s.rentInvoice.signature === undefined) s.rentInvoice.signature = '';
  if (s.rentInvoice.useDigitalSignature === undefined) s.rentInvoice.useDigitalSignature = false;
  if (s.rentInvoice.exportFileName === undefined) s.rentInvoice.exportFileName = '';
  // Invoice new fields migration
  if (s.invoice.signature === undefined) s.invoice.signature = '';
  if (s.invoice.useDigitalSignature === undefined) s.invoice.useDigitalSignature = false;
  if (!s.poster) {
    const old = s.coverPage as any;
    if (old.services || old.galleryImages || old.tagline) {
      s.poster = { companyName: old.companyName || 'wXp', tagline: old.tagline || '', services: old.services || [], contactPhone: old.contactPhone || '', contactEmail: old.contactEmail || '', contactAddress: old.contactAddress || '', contactWhatsapp: '', logoUrl: old.logoUrl || '', galleryImages: old.galleryImages || [], headline: '', subtitle: '', highlightCallout: '', featureBadges: [], floorPlanUrl: '' };
      s.coverPage = { companyName: old.companyName || 'wXp', logoUrl: old.logoUrl || '', projectDescription: '', renderImageUrl: '', contactPhone: old.contactPhone || '', contactEmail: old.contactEmail || '', contactAddress: old.contactAddress || '', signature: '', useDigitalSignature: false };
    } else {
      s.poster = defaultPoster();
    }
  }
  // Photo ID migration
  if (!s.photoId) s.photoId = defaultPhotoId();
  // Invoice payments migration
  if (s.invoice.showPayments === undefined) s.invoice.showPayments = false;
  if (!s.invoice.paymentsReceived) s.invoice.paymentsReceived = [];
  // Poster new-fields migration
  if (s.poster) {
    if (!s.poster.headline) s.poster.headline = '';
    if (!s.poster.subtitle) s.poster.subtitle = '';
    if (!s.poster.highlightCallout) s.poster.highlightCallout = '';
    if (!s.poster.featureBadges) s.poster.featureBadges = [];
    if (!s.poster.floorPlanUrl) s.poster.floorPlanUrl = '';
    if (!s.poster.contactWhatsapp) s.poster.contactWhatsapp = '';
  }

  // Always rebuild to keep in sync with priceDatabase
  s.materials = rebuildMaterials(s.priceDatabase, s.materials);

  // Migrate: assign group to materials that don't have one
  s.materials = s.materials.map(m => m.group ? m : { ...m, group: inferMaterialGroup(m.name) });

  // Migrate: ensure customMaterialGroups exists
  if (!s.customMaterialGroups) s.customMaterialGroups = [];

  // Migrate: ensure categoryMappingRules exists
  if (!s.categoryMappingRules) s.categoryMappingRules = [];

  // Migrate: ensure draftSketches exists
  if (!s.draftSketches) s.draftSketches = [];
  s.draftSettings = { ...defaultDraftSettings(), ...(s.draftSettings || {}) };
  s.drawingSettings = { ...defaultDrawingSettings(), ...(s.drawingSettings || {}) };
  // Migrate: drawing positions keep the same model; ensure rotation exists
  for (const d of s.drawingRegister || []) {
    if (d.previewPosition && d.previewPosition.rotation === undefined) d.previewPosition.rotation = 0;
  }
  // Migrate: ensure each draftSketch has rotation
  for (const ds of s.draftSketches) {
    if (ds.rotation === undefined) ds.rotation = 0;
  }

  // Migrate (v3.45): old default company name the old name → "wXp" (only exact untouched defaults)
  for (const blk of [s.invoice, s.coverPage, s.poster, s.titleBlock] as Array<{ companyName?: string } | undefined>) {
    if (blk && blk.companyName === 'wauXpress') blk.companyName = 'wXp';
  }

  // v6.0: the built-in Version History loads only when it is opened (src/versionHistory.ts);
  // state keeps just entries of its own, so start-up and saving stay light
  s.versionHistory = (Array.isArray(s.versionHistory) ? s.versionHistory : []).filter((e: VersionEntry) => e && !isBuiltInHistory(e.id));

  // Seed default materials from BOQ if materials list is empty (no price database yet)
  if (s.materials.length === 0) {
    s.materials = getDefaultMaterials();
  }

  // Change log is capped (~100 steps, newest 12 keep restore points) — trims old Zite-era backups on open.
  if (Array.isArray(s.changeLog) && s.changeLog.length > 0) s.changeLog = capChangeLog(s.changeLog);

  return s;
}

function migrateFromV2(): void {
  if (!kv.getItem(STORAGE_KEY)) {
    const oldSession = kv.getItem(OLD_STORAGE_KEY);
    if (oldSession) {
      kv.setItem(STORAGE_KEY, oldSession);
    }
  }
  if (!kv.getItem(PROJECTS_KEY)) {
    const oldProjects = kv.getItem(OLD_PROJECTS_KEY);
    if (oldProjects) {
      kv.setItem(PROJECTS_KEY, oldProjects);
    }
  }
}

const DATAURL_MIGRATION_KEY = 'wxp_migr_strip_dataurls_v1';

function stripDrawingDataUrls(drawings: any[] | undefined): any[] | undefined {
  if (!Array.isArray(drawings)) return drawings;
  return drawings.map((d: any) => {
    const next = { ...d };
    if (typeof next.thumbnailUrl === 'string' && next.thumbnailUrl.startsWith('data:')) delete next.thumbnailUrl;
    if (typeof next.previewDataUrl === 'string' && next.previewDataUrl.startsWith('data:')) delete next.previewDataUrl;
    return next;
  });
}

/** One-time cleanup: remove embedded preview images from drawings in the session and all saved projects */
function migrateStripDataUrls() {
  if (kv.getItem(DATAURL_MIGRATION_KEY)) return;
  try {
    const s = kv.getItem(STORAGE_KEY);
    if (s) {
      const parsed = JSON.parse(s);
      parsed.drawingRegister = stripDrawingDataUrls(parsed.drawingRegister);
      kv.setItem(STORAGE_KEY, JSON.stringify(parsed));
    }
    const p = kv.getItem(PROJECTS_KEY);
    if (p) {
      const projects = JSON.parse(p);
      if (Array.isArray(projects)) {
        const cleaned = projects.map((proj: any) => proj?.state ? { ...proj, state: { ...proj.state, drawingRegister: stripDrawingDataUrls(proj.state.drawingRegister) } } : proj);
        kv.setItem(PROJECTS_KEY, JSON.stringify(cleaned));
      }
    }
    kv.setItem(DATAURL_MIGRATION_KEY, new Date().toISOString());
  } catch { /* leave data untouched on failure; retry next load */ }
}

/** Size breakdown of a backup payload, largest parts first */
export function analyzeBackupSize(data: any): { totalBytes: number; parts: { label: string; bytes: number }[] } {
  const size = (v: unknown) => (v === undefined ? 0 : new Blob([JSON.stringify(v)]).size);
  const session = data?.session || {};
  const parts = [
    { label: 'Saved projects', bytes: size(data?.projects) },
    { label: 'Price database', bytes: size(data?.priceDatabase) + size(session.priceDatabase) },
    { label: 'Materials', bytes: size(data?.materials) + size(session.materials) },
    { label: 'Supplier quotes', bytes: size(data?.supplierQuotes) + size(session.supplierQuotes) },
    { label: 'Drawing register', bytes: size(session.drawingRegister) },
    { label: '3D drafts', bytes: size(session.draftSketches) },
    { label: 'Invoices & signatures', bytes: size(session.invoice) + size(session.rentInvoice) + size(session.coverPage) + size(session.poster) },
    { label: 'Version history', bytes: size(session.versionHistory) },
    { label: 'Change history', bytes: size(session.changeLog) },
    { label: 'Notes & error log', bytes: size(data?.notes) + size(data?.errorLog) },
  ];
  const totalBytes = size(data);
  const known = parts.reduce((s, p) => s + p.bytes, 0);
  if (totalBytes - known > 1024) parts.push({ label: 'Other settings', bytes: totalBytes - known });
  parts.sort((a, b) => b.bytes - a.bytes);
  return { totalBytes, parts };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function getInitialState(): AppState {
  migrateFromV2();
  migrateStripDataUrls();
  const saved = kv.getItem(STORAGE_KEY);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (parsed && parsed.project) return migrateState(parsed);
    } catch { /* fallthrough */ }
  }
  return defaultState();
}

export function defaultState(): AppState {
  return {
    project: {
      name: '',
      location: '',
      client: '',
      contractor: '',
      date: new Date().toISOString().slice(0, 10),
      referenceNo: '',
    },
    dimensions: {
      mode: 'simple',
      length: 12,
      width: 6,
      height: 2.4,
      partitionLM: 9,
      walls: [],
    },
    openings: [
      { id: 'o1', type: 'door', label: 'External Door', width: 0.82, height: 2.04, qty: 1 },
      { id: 'o2', type: 'door', label: 'Internal Door', width: 0.82, height: 2.04, qty: 3 },
      { id: 'o3', type: 'window', label: 'Louvre Window (8 blade)', width: 1.2, height: 0.9, qty: 6 },
      { id: 'o4', type: 'window', label: 'Louvre Window (4 blade)', width: 0.6, height: 0.9, qty: 1 },
    ],
    costToggles: {
      labour: true,
      labourRate: 0,
      freight: true,
      freightRate: 0,
      contingency: true,
      contingencyRate: 0,
      wallLinings: true,
      roofing: true,
    },
    cladding: {
      interior: 'PLYW',
      exterior: 'WBRD',
    },
    categories: getDefaultCategories(),
    buildVersions: [],
    activeVersionId: null,
    invoice: defaultInvoice(),
    rentInvoice: defaultRentInvoice(),
    viewMode: 'desktop',
    mobileTab: 'setup',
    activeCategoryId: 'formwork',
    showQuoteReferences: false,
    quoteReferences: [],
    timberCutOverrides: {},
    priceDatabase: [],
    recycleBin: [],
    materialRecycleBin: [],
    supplierQuotes: [],
    materials: getDefaultMaterials(),
    customMaterialGroups: [],
    categoryMappingRules: [],
    drawingRegister: [],
    draftSketches: [],
    draftSettings: defaultDraftSettings(),
    drawingSettings: defaultDrawingSettings(),
    coverPage: defaultCoverPage(),
    poster: defaultPoster(),
    photoId: defaultPhotoId(),
    titleBlock: defaultTitleBlock(),
    paperSize: 'A4' as const,
    transmittal: defaultTransmittal(),
    versionHistory: [],
  };
}

/**
 * The rollover merge (see platform/rollover.ts). Quotes, prices and materials from `incoming` are ADDED to `base`:
 * nothing is removed, newer work is never overwritten (the newer copy of the same record wins and the older
 * price is kept in its price history), and things you deleted yourself stay deleted.
 */
export function mergeTeamData(
  base: AppState,
  incoming: { priceDatabase?: any[]; supplierQuotes?: any[]; materials?: any[] },
): { priceDatabase: any[]; supplierQuotes: any[]; materials: any[]; report: MergeReport } {
  const r = mergeDatabase(base, incoming, getTombstones(), !takeIgnoreDeletions());
  return { priceDatabase: r.priceDatabase, supplierQuotes: r.supplierQuotes, materials: r.materials, report: r.report };
}

/**
 * Everything a Restore / folder restore / archive restore does, in one place.
 *  - the current working project is first kept as a saved project (a restore never loses unsaved work)
 *  - the file's database is ADDED to yours (rollover); its working project replaces the open one
 *  - the app's own version history and undo log always stay the app's: a file can never change them
 *  - bins, deletion marks, notes, description library and confirmed links are added up, never replaced
 */
export function restoreFromBackup(data: any, local: AppState): { state: AppState; merged: ReturnType<typeof mergeTeamData>; categoriesFallback: boolean; notes: any[] } {
  const hasWork = (local.categories || []).some(c => (c.items || []).length > 0) || !!local.project?.name;
  if (hasWork) { try { saveProjectVersion(local); } catch { /* best effort */ } }

  const ignore = peekIgnoreDeletions();
  // deletion marks from the file are added to ours (never for things still on this device)
  const localIds = idsOf(local);
  saveTombstones(mergeTombstones(getTombstones(), data.tombstones, { price: localIds.price, quote: localIds.quote, material: localIds.material }));

  let state: AppState = local;
  if (data.session && typeof data.session === 'object') state = migrateState({ ...data.session }, data);
  const categoriesFallback = !!(state as any)._categoriesFallback;
  delete (state as any)._categoriesFallback;

  const merged = mergeTeamData(local, {
    priceDatabase: data.priceDatabase || data.session?.priceDatabase || [],
    supplierQuotes: data.supplierQuotes || data.session?.supplierQuotes || [],
    materials: data.materials || data.session?.materials || [],
  });
  state.priceDatabase = merged.priceDatabase; state.supplierQuotes = merged.supplierQuotes; state.materials = merged.materials;

  // app-owned: history and undo log stay the app's
  const lv = Array.isArray(local.versionHistory) ? local.versionHistory : [];
  state.versionHistory = lv.filter(e => !isBuiltInHistory(e.id));
  state.changeLog = local.changeLog ?? [];
  // bins and small lists are added up
  const union = (a: any[] = [], b: any[] = []) => { const seen = new Set(a.map(x => x?.id ?? JSON.stringify(x))); return [...a, ...b.filter(x => !seen.has(x?.id ?? JSON.stringify(x)))]; };
  const live = new Set([...state.priceDatabase, ...state.materials].map((x: any) => x.id));
  state.recycleBin = union(local.recycleBin, state.recycleBin).filter((x: any) => !live.has(x.id));
  state.materialRecycleBin = union(local.materialRecycleBin, state.materialRecycleBin).filter((x: any) => !live.has(x.id));
  state.customMaterialGroups = union(local.customMaterialGroups as any[], state.customMaterialGroups as any[]) as any;
  state.categoryMappingRules = union(local.categoryMappingRules as any[], state.categoryMappingRules as any[]);
  (state as any).codeMappings = union((local as any).codeMappings, (state as any).codeMappings);

  const notes = newNotes(getNotes(), Array.isArray(data.notes) ? data.notes : [], getTombstones().note, !ignore);
  // v6.2 business admin (clients, jobs, invoices…): added up like the database, never replaced
  if (data.business && typeof data.business === 'object') { try { saveBusiness(mergeBusiness(getBusiness(), data.business, !ignore)); } catch (e) { console.error('Business restore failed', e); } }
  return { state, merged, categoriesFallback, notes };
}

/* ─── Notes (localStorage) ─── */

const NOTES_KEY = 'wxp_notes_v1';

export interface NoteItem {
  id: string;
  text: string;
  completed: boolean;
  createdAt: string;
  /** v3.27 voice note: uploaded audio recording */
  audioUrl?: string;
  /** v3.27 voice note length in seconds */
  durationSec?: number;
  /** v3.27 where the note was made, e.g. "Project X · BOQ · Roofing" */
  context?: string;
  /** v3.28 voice note: the raw transcript before clean-up */
  rawText?: string;
  /** v3.28 how the voice note was cleaned: on-device AI or built-in tidy */
  cleanedBy?: 'ai' | 'tidy';
}

export const NOTES_CHANGED_EVENT = 'wxp:notes-changed';

export function getNotes(): NoteItem[] {
  try {
    const raw = kv.getItem(NOTES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveNotes(notes: NoteItem[]) {
  try {
    const before = getNotes().map(n => n.text || '');
    const r = applyNoteRemovals(getTombstones(), before, notes.map(n => n.text || ''));
    if (r.changed) saveTombstones(r.tomb);
  } catch { /* tracking is best effort */ }
  try { kv.setItem(NOTES_KEY, JSON.stringify(notes)); }
  catch (e) { console.error('Notes save failed (browser storage full?)', e); }
  window.dispatchEvent(new Event(NOTES_CHANGED_EVENT));
}

/* ─── Backup tracking ─── */

const LAST_BACKUP_KEY = 'wxp_last_backup_date';

export function recordBackupDate() {
  kv.setItem(LAST_BACKUP_KEY, new Date().toISOString());
}

export function getLastBackupDate(): Date | null {
  const raw = kv.getItem(LAST_BACKUP_KEY);
  if (!raw) return null;
  const d = new Date(raw);
  return isNaN(d.getTime()) ? null : d;
}

const DISMISS_BACKUP_KEY = 'wxp_backup_dismissed_date';

export function dismissBackupPrompt() {
  // Record dismiss separately — won't nag again for 7 days even without a backup
  kv.setItem(DISMISS_BACKUP_KEY, new Date().toISOString());
}

export function getLastDismissDate(): Date | null {
  const raw = kv.getItem(DISMISS_BACKUP_KEY);
  if (!raw) return null;
  const d = new Date(raw);
  return isNaN(d.getTime()) ? null : d;
}

/* ─── Local persistence ─── */

let saveTimer: ReturnType<typeof setTimeout> | null = null;

export function saveState(state: AppState) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => writeSession(state), 800);
}

let storageWarned = false;
onStorageError(() => {
  if (storageWarned) return;
  storageWarned = true;
  import('sonner').then(({ toast }) => toast.error('Could not save to this device\'s storage (disk full or private mode?). Export a JSON backup now to keep a safe copy.', { duration: 15000 }));
});

/** The whole session is one IndexedDB value (via kv) — no ~5 MB localStorage limit, no slimming needed. */
let idSnap: IdSnapshot | null = null;
/** Anything that left the database since the last save was deleted by you: remember it so an old file cannot bring it back. */
function trackDeletions(state: AppState) {
  try {
    if (!idSnap) { const raw = kv.getItem(STORAGE_KEY); idSnap = idsOf(raw ? JSON.parse(raw) : null); }
    const cur = idsOf(state);
    const { tomb, changed } = applyRemovals(getTombstones(), idSnap, cur);
    if (changed) saveTombstones(tomb);
    idSnap = cur;
  } catch (e) { console.warn('deletion tracking skipped', e); }
}

function writeSession(state: AppState) {
  trackDeletions(state);
  try { kv.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch (e) { console.error('Session save failed', e); }
}

/** Kept for API compatibility with App.tsx: there is no separate overflow copy any more. */
export async function loadOverflowSession(): Promise<AppState | null> { return null; }

export function clearState() {
  kv.removeItem(STORAGE_KEY);
}



/* ─── Project snapshots (local + cloud) ─── */

export function getSavedProjects(): SavedProject[] {
  try {
    const raw = kv.getItem(PROJECTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function persistProjects(projects: SavedProject[]) {
  kv.setItem(PROJECTS_KEY, JSON.stringify(projects));
}

export function saveProjectVersion(state: AppState): SavedProject {
  const projects = getSavedProjects();
  const baseName = state.project.name || 'Untitled Project';
  const suffix = state.viewMode === 'mobile' ? 'Mobile' : state.viewMode === 'laptop' ? 'Laptop' : 'Desktop';
  const projName = `${baseName} - ${suffix}`;

  const existingIndex = projects.findIndex(p => p.projectName === projName);

  const uniqueNames = [...new Set(projects.map(p => p.projectName))];
  let projectNumber = uniqueNames.indexOf(projName);
  if (projectNumber === -1) projectNumber = uniqueNames.length;
  projectNumber += 1;

  let saved: SavedProject;

  if (existingIndex !== -1) {
    projects[existingIndex].savedAt = new Date().toISOString();
    projects[existingIndex].state = { ...state };
    projects[existingIndex].projectNumber = projectNumber;
    persistProjects(projects);
    saved = projects[existingIndex];
  } else {
    saved = {
      id: `proj_${Date.now()}`,
      projectName: projName,
      projectNumber,
      version: 1,
      savedAt: new Date().toISOString(),
      state: { ...state },
    };
    projects.push(saved);
    persistProjects(projects);
  }

  return saved;
}

export function deleteProjectVersion(id: string) {
  persistProjects(getSavedProjects().filter(p => p.id !== id));
}

export function loadProjectVersion(id: string): AppState | null {
  const local = getSavedProjects().find(p => p.id === id);
  if (local) return migrateState(local.state);
  return null;
}

export function importProjects(newProjects: SavedProject[]): number {
  const existing = getSavedProjects();
  const existingIds = new Set(existing.map(p => p.id));
  const toAdd = newProjects.filter(p => !existingIds.has(p.id));
  if (toAdd.length > 0) {
    persistProjects([...existing, ...toAdd]);
  }
  return toAdd.length;
}

export function exportAllData(
  currentState: AppState,
  overrides?: {
    projects?: SavedProject[];
    priceDatabase?: any[];
    supplierQuotes?: any[];
    materials?: any[];
  },
): object {
  const device = typeof window !== 'undefined' && window.innerWidth < 768 ? 'Mobile' : 'Desktop';
  const rawProjects = overrides?.projects ?? getSavedProjects();

  // Safety: if session categories are missing/empty, try to recover from saved projects
  if (!Array.isArray(currentState.categories) || currentState.categories.length === 0) {
    const sorted = [...rawProjects].sort((a, b) => {
      const ta = a.savedAt || '';
      const tb = b.savedAt || '';
      return tb.localeCompare(ta);
    });
    for (const p of sorted) {
      if (p.state?.categories && Array.isArray(p.state.categories) && p.state.categories.length > 0) {
        currentState = { ...currentState, categories: p.state.categories };
        break;
      }
    }
  }

  /** Strip fileUrl, previewDataUrl from drawings — only driveFileId + metadata are backed up */
  const stripDrawings = (drawings?: any[]) =>
    (drawings || []).map((d: any) => {
      const { fileUrl, previewDataUrl, ...rest } = d;
      if (typeof rest.thumbnailUrl === 'string' && rest.thumbnailUrl.startsWith('data:')) delete rest.thumbnailUrl;
      // Keep fileUrl only when the drawing has no Drive copy — otherwise the file would be lost on restore
      return d.driveFileId || (typeof fileUrl === 'string' && fileUrl.startsWith('data:')) ? rest : { ...rest, fileUrl };
    });

  const sessionState = {
    ...currentState,
    priceDatabase: overrides?.priceDatabase ?? currentState.priceDatabase,
    supplierQuotes: overrides?.supplierQuotes ?? currentState.supplierQuotes,
    materials: overrides?.materials ?? currentState.materials,
    drawingRegister: stripDrawings(currentState.drawingRegister),
  };

  const slimProjects = rawProjects.map((p: any) => ({
    ...p,
    state: p.state ? { ...p.state, drawingRegister: stripDrawings(p.state.drawingRegister) } : p.state,
  }));

  return stampSchema(toSaveFile({
    version: 'v3a',
    exportedAt: new Date().toISOString(),
    exportedFrom: { device, at: new Date().toISOString() },
    session: sessionState,
    projects: slimProjects,
    priceDatabase: overrides?.priceDatabase ?? currentState.priceDatabase,
    supplierQuotes: overrides?.supplierQuotes ?? currentState.supplierQuotes,
    materials: overrides?.materials ?? currentState.materials,
    notes: getNotes(),
    errorLog: getErrorLogForExport(),
    descriptionLibrary: getDescriptionLibrary(),
    searchPriority: getSearchPriority(),
    searchHistory: getSearchHistory(),
    calculator: getCalcData(),
    confirmedLinks: getConfirmedLinks(),
    tombstones: getTombstones(),
    business: getBusiness(),
  }));
}

const PROVENANCE_KEY = 'wxp8_import_provenance';

export interface ImportProvenance {
  exportedFrom?: { device: string; at: string; method?: string };
  importedFrom: { device: string; at: string; method?: string };
}

export function saveImportProvenance(info: ImportProvenance) {
  kv.setItem(PROVENANCE_KEY, JSON.stringify(info));
}

export function getImportProvenance(): ImportProvenance | null {
  try {
    const raw = kv.getItem(PROVENANCE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/* ── Version History ── */

/* ── Auto-save time ── */
const AUTO_SAVE_KEY = 'wxp_last_autosave';
// Ask the browser not to evict this app's data when the disk gets low.
// (v5.3: the old in-app Snapshots were removed; anything already stored stays untouched in IndexedDB.)
(async () => { try { await navigator.storage?.persist?.(); } catch { /* not supported */ } })();

export function getLastAutoSaveTime(): string | null {
  return kv.getItem(AUTO_SAVE_KEY);
}

export function recordAutoSave() {
  kv.setItem(AUTO_SAVE_KEY, new Date().toISOString());
}

/* ── BOQ Templates ── */
const TEMPLATES_KEY = 'wxp_templates_v1';
const MAX_TEMPLATES = 20;

function getCommercialTemplate(): Category[] {
  const cats = getDefaultCategories();
  return [
    ...cats,
    { id: 'fire_protection', label: 'H. Fire Protection', items: [] },
    { id: 'hvac', label: 'I. HVAC', items: [] },
    { id: 'lift_elevator', label: 'J. Lift / Elevator', items: [] },
    { id: 'facade', label: 'K. Facade Works', items: [] },
    { id: 'landscaping', label: 'L. Landscaping', items: [] },
  ];
}

function getRenovationTemplate(): Category[] {
  return [
    { id: 'demolition', label: 'A. Demolition', items: [] },
    { id: 'structural', label: 'B. Structural Repairs', items: [] },
    { id: 'flooring', label: 'C. Flooring', items: [] },
    { id: 'painting', label: 'D. Painting', items: [] },
    { id: 'electrical', label: 'E. Electrical', items: [] },
    { id: 'plumbing_reno', label: 'F. Plumbing', items: [] },
  ];
}

export function getBuiltInTemplates(): BOQTemplate[] {
  return [
    { id: 'builtin_residential', name: 'Residential (Default)', builtIn: true, timestamp: '', categories: getDefaultCategories() },
    { id: 'builtin_commercial', name: 'Commercial', builtIn: true, timestamp: '', categories: getCommercialTemplate() },
    { id: 'builtin_renovation', name: 'Renovation', builtIn: true, timestamp: '', categories: getRenovationTemplate() },
  ];
}

export function getUserTemplates(): BOQTemplate[] {
  try {
    const raw = kv.getItem(TEMPLATES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function persistTemplates(templates: BOQTemplate[]) {
  try { kv.setItem(TEMPLATES_KEY, JSON.stringify(templates)); }
  catch (e) { console.error('Template save failed (browser storage full?)', e); }
}

/** Save current categories as a named template (strips quantities/rates/overrides) */
export function saveAsTemplate(name: string, categories: Category[]): BOQTemplate {
  const templates = getUserTemplates();
  const stripped: Category[] = categories.map(cat => ({
    ...cat,
    items: cat.items.map(it => ({
      ...it,
      qty: 0,
      rate: 0,
      total: 0,
      overrides: {},
      locked: false,
      rateSource: undefined,
      materialId: undefined,
      unlinked: false,
    })),
  }));
  const tmpl: BOQTemplate = {
    id: `tmpl_${Date.now()}`,
    name,
    timestamp: new Date().toISOString(),
    categories: stripped,
  };
  templates.unshift(tmpl);
  while (templates.length > MAX_TEMPLATES) templates.pop();
  persistTemplates(templates);
  return tmpl;
}

export function deleteTemplate(id: string) {
  persistTemplates(getUserTemplates().filter(t => t.id !== id));
}

/* ── Version History (build log): the built-in entries live in src/versionHistory.ts (v6.0, loaded on demand) ── */
/** Built-in history entries have ids vh_<digits>; they are never stored in state or save files any more. */
export const isBuiltInHistory = (id: unknown) => typeof id === 'string' && /^vh_\d+$/.test(id);

export function addVersionEntry(
  state: AppState,
  title: string,
  description: string,
  conversationLog: string,
): AppState {
  const history = state.versionHistory || [];
  // Determine next version
  let nextMajor = 1;
  let nextMinor = 6;
  if (history.length > 0) {
    const last = history[history.length - 1];
    const parts = last.version.split('.');
    nextMajor = parseInt(parts[0]) || 1;
    nextMinor = (parseInt(parts[1]) || 0) + 1;
  }
  const version = `${nextMajor}.${nextMinor}`;

  const entry: VersionEntry = {
    id: `vh_${version.replace('.', '')}`,
    version,
    timestamp: new Date().toISOString(),
    title,
    description,
    conversationLog,
    continuationPrompt: `You are continuing development on wXp! — a construction estimating app for PNG builders. Current version: ${version}. Last update: "${title}" — ${description}. Read the full version history in the app's Version History panel (clock icon in header) for complete context of all prior builds. Then ask the user what to build next.`,
  };

  return { ...state, versionHistory: [...history, entry] };
}

/* ── Export Version Tracking ── */

const LAST_EXPORT_VERSION_KEY = 'wxp_last_export_version';
const LAST_EXPORT_ENTRY_COUNT_KEY = 'wxp_last_export_entry_count';

export function getLastExportVersion(): string | null {
  return kv.getItem(LAST_EXPORT_VERSION_KEY);
}

export function getLastExportEntryCount(): number {
  const raw = kv.getItem(LAST_EXPORT_ENTRY_COUNT_KEY);
  return raw ? parseInt(raw) || 0 : 0;
}

export function recordExportVersion(version: string, entryCount: number) {
  kv.setItem(LAST_EXPORT_VERSION_KEY, version);
  kv.setItem(LAST_EXPORT_ENTRY_COUNT_KEY, String(entryCount));
}

/**
 * Compute the next version based on how many new version history entries
 * have been added since the last export.
 * - 0 new entries → patch bump (e.g. 2.2 → 2.2.1)
 * - 1 new entry → minor bump (e.g. 2.2 → 2.3)
 * - 2+ new entries → major bump (e.g. 2.2 → 3.0)
 */
export function computeExportVersion(state: AppState): {
  version: string;
  newEntries: number;
  bumpType: 'major' | 'minor' | 'patch' | 'none';
} {
  const history = state.versionHistory || [];
  const lastCount = getLastExportEntryCount();
  const newEntries = Math.max(0, history.length - lastCount);

  // Get current latest version from history
  let latestVersion = '1.0';
  if (history.length > 0) {
    latestVersion = history[history.length - 1].version;
  }

  const parts = latestVersion.split('.');
  const major = parseInt(parts[0]) || 1;
  const minor = parseInt(parts[1]) || 0;
  const patch = parseInt(parts[2]) || 0;

  if (lastCount === 0) {
    // First export ever — use current version as-is
    return { version: latestVersion, newEntries: 0, bumpType: 'none' };
  }

  if (newEntries >= 2) {
    // Major bump
    return { version: `${major + 1}.0`, newEntries, bumpType: 'major' };
  } else if (newEntries === 1) {
    // Minor bump
    return { version: `${major}.${minor + 1}`, newEntries, bumpType: 'minor' };
  } else {
    // Patch bump (re-export with no new app changes)
    return { version: `${major}.${minor}.${patch + 1}`, newEntries, bumpType: 'patch' };
  }
}
