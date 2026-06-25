'use client';

import { FormEvent, ReactNode, useEffect, useMemo, useState } from 'react';

import { ModelViewer } from '@/components/model-viewer';
import {
  BuildForgeProject,
  ProjectDraftInput,
  validateProjectInput,
} from '@/lib/project-store';
import {
  createApiProject,
  generateApiConcept,
  loadApiProjects,
  requestApiProjectGeneration,
  searchApiStyles,
} from '@/lib/storage/client-api-project-store';
import type { StyleCandidate } from '@/lib/style/civitai';
import { FigureSpec, GeneratedArtifact, GenerationProviderId } from '@/types/build-packet';

const figureScales: FigureSpec['scale'][] = ['mini', 'tabletop', 'six-inch', 'one-sixth', 'custom'];
const scaleLabels: Record<FigureSpec['scale'], string> = {
  mini: 'Mini desk figure',
  tabletop: 'Tabletop game size',
  'six-inch': '6 inch collectible',
  'one-sixth': 'Premium large figure',
  custom: 'Custom size',
};
const emptyDraft: ProjectDraftInput = {
  name: '',
  rawPrompt: '',
  category: 'figurine',
  designStyle: 'premium painted collectible',
  targetUseCase: 'display figure',
  fabricationMethod: 'sla',
  materialPreference: 'SLA resin',
  budgetUsd: undefined,
  complexity: 'moderate',
  generationProvider: 'demo',
  figureScale: 'six-inch',
  figurePose: '',
  figureAccessories: '',
  figureBaseStyle: 'machined display plinth',
  figureFinishStyle: 'paint-ready resin sculpt with crisp readable forms',
  figureArticulation: 'static',
  originalityDirection:
    'Use references for scale, pose quality, and display expectations only. Create a new character design.',
  ipOverrideAccepted: false,
  notes: '',
  tags: ['figure-mode', 'demo-mode'],
};

type AppView = 'forge' | 'workshop' | 'library';

export function BuildForgeApp() {
  const [projects, setProjects] = useState<BuildForgeProject[]>([]);
  const [draft, setDraft] = useState<ProjectDraftInput>(emptyDraft);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<AppView>('forge');
  const [errors, setErrors] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isRequestingGeneration, setIsRequestingGeneration] = useState(false);
  const [isGeneratingConcept, setIsGeneratingConcept] = useState(false);
  const [preferredProviders, setPreferredProviders] = useState<Record<string, GenerationProviderId>>({});
  const [orderFinish, setOrderFinish] = useState('Paint-ready resin');
  const [orderEmail, setOrderEmail] = useState('');
  const [orderNotice, setOrderNotice] = useState('');
  const [styleCandidates, setStyleCandidates] = useState<StyleCandidate[]>([]);
  const [selectedStyleId, setSelectedStyleId] = useState<string | null>(null);
  const [isSearchingStyles, setIsSearchingStyles] = useState(false);
  const [styleNotice, setStyleNotice] = useState('');

  const selectedProject = useMemo(
    () => projects.find((project) => project.id === selectedId) || projects[0],
    [projects, selectedId]
  );
  const artifact = selectedProject?.packet.generatedArtifacts[0];
  const generationStatus = getGenerationStatus(artifact);
  const activeGenerationProvider =
    (selectedProject
      ? preferredProviders[selectedProject.id] ||
        artifact?.provider ||
        selectedProject.intake.generationProvider ||
        selectedProject.packet.enhancedSpec.providerId
      : null) || 'demo';
  const selectedStyle = styleCandidates.find((style) => style.id === selectedStyleId) || styleCandidates[0];
  const estimatedOrderTotal = selectedProject ? estimateOrderTotal(selectedProject, orderFinish) : 0;
  const draftHasContent = Boolean(draft.name.trim() || draft.rawPrompt.trim());
  const forgeProject = draftHasContent ? null : selectedProject;
  const latestConcept = forgeProject?.references.find((reference) => reference.source === 'generated' && reference.imageUrl);

  useEffect(() => {
    let isMounted = true;

    async function loadProjects() {
      try {
        const nextProjects = await loadApiProjects();
        if (!isMounted) return;
        setProjects(nextProjects);
        setSelectedId(nextProjects[0]?.id || null);
      } catch (error) {
        if (!isMounted) return;
        setErrors([error instanceof Error ? error.message : 'Could not load projects.']);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadProjects();
    return () => {
      isMounted = false;
    };
  }, []);

  async function submitProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const preparedDraft = prepareDraftForSave(draft);
    const nextErrors = validateProjectInput(preparedDraft);
    if (nextErrors.length > 0) {
      setErrors(nextErrors);
      return;
    }

    setIsSaving(true);
    try {
      const selectedGenerationProvider = preparedDraft.generationProvider || 'demo';
      const project = await createApiProject({ ...preparedDraft, generationProvider: 'demo' });
      setProjects([project, ...projects.filter((item) => item.id !== project.id)]);
      setSelectedId(project.id);
      setPreferredProviders((current) => ({ ...current, [project.id]: selectedGenerationProvider }));
      setDraft(emptyDraft);
      setErrors([]);
      setActiveView('forge');
      try {
        const styleResponse = await searchApiStyles(
          project.packet.ipSafetyRewrite.rewrittenPrompt,
          project.references.map((reference) => reference.sourceUrl || reference.sourceTitle || reference.id)
        );
        setStyleCandidates(styleResponse.styles);
        setSelectedStyleId(styleResponse.styles[0]?.id || null);
        setStyleNotice('Pick a look, then spin a picture.');
      } catch {
        setStyleNotice('Your idea is saved. You can still make the picture from here.');
      }
    } catch (error) {
      setErrors([error instanceof Error ? error.message : 'Could not save this figure idea.']);
    } finally {
      setIsSaving(false);
    }
  }

  async function requestGeneration() {
    if (!selectedProject) {
      setErrors(['Save a figure idea before creating the model preview.']);
      return;
    }

    setIsRequestingGeneration(true);
    try {
      const project = await requestApiProjectGeneration(
        selectedProject.id,
        activeGenerationProvider as GenerationProviderId,
        selectedStyle
      );
      setProjects((currentProjects) =>
        currentProjects.map((item) => (item.id === project.id ? project : item))
      );
      setSelectedId(project.id);
      setPreferredProviders((current) => ({
        ...current,
        [project.id]: activeGenerationProvider as GenerationProviderId,
      }));
      setErrors([]);
    } catch (error) {
      setErrors([
        error instanceof Error
          ? error.message
          : 'Could not request model generation. The generation endpoint may not be installed yet.',
      ]);
    } finally {
      setIsRequestingGeneration(false);
    }
  }

  async function searchStyles() {
    if (!selectedProject) {
      setErrors(['Save a figure idea before finding styles.']);
      return;
    }

    setIsSearchingStyles(true);
    try {
      const response = await searchApiStyles(
        selectedProject.packet.ipSafetyRewrite.rewrittenPrompt,
        selectedProject.references.map((reference) => reference.sourceUrl || reference.sourceTitle || reference.id)
      );
      setStyleCandidates(response.styles);
      setSelectedStyleId(response.styles[0]?.id || null);
      setStyleNotice(response.note || '');
      setErrors([]);
    } catch (error) {
      setErrors([error instanceof Error ? error.message : 'Could not find styles.']);
    } finally {
      setIsSearchingStyles(false);
    }
  }

  async function generateConcept() {
    if (!selectedProject) {
      setErrors(['Save a figure idea before generating concept art.']);
      return;
    }
    if (!selectedStyle) {
      setErrors(['Find and choose a style first.']);
      return;
    }

    setIsGeneratingConcept(true);
    try {
      const project = await generateApiConcept(selectedProject.id, selectedStyle);
      setProjects((currentProjects) =>
        currentProjects.map((item) => (item.id === project.id ? project : item))
      );
      setSelectedId(project.id);
      setErrors([]);
      setStyleNotice('Concept art generated and attached as a project reference.');
    } catch (error) {
      setErrors([error instanceof Error ? error.message : 'Could not make the picture.']);
    } finally {
      setIsGeneratingConcept(false);
    }
  }

  function startNewFigure() {
    setDraft(emptyDraft);
    setSelectedId(null);
    setErrors([]);
    setStyleNotice('');
    setActiveView('forge');
  }

  function openProject(project: BuildForgeProject, view: AppView = 'workshop') {
    setDraft(emptyDraft);
    setSelectedId(project.id);
    setErrors([]);
    setActiveView(view);
  }

  function reserveOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedProject) {
      setErrors(['Create a figure before starting an order.']);
      return;
    }
    if (!orderEmail.includes('@')) {
      setErrors(['Add an email so we can send the checkout link and shipping updates.']);
      return;
    }
    setErrors([]);
    setOrderNotice(
      `Order request saved for ${selectedProject.name}. Next step: send checkout, confirm address, then print and ship.`
    );
  }

  return (
    <main className="forge-shell forge-shell-simple manifold-shell">
      <header className="forge-topbar forge-appbar">
        <button type="button" onClick={startNewFigure} className="forge-brand-button">
          <span className="forge-kicker">Manifold</span>
          <strong>Thought to atom</strong>
        </button>
        <nav className="forge-view-tabs" aria-label="Compile steps">
          <button
            type="button"
            onClick={() => setActiveView('forge')}
            className={activeView === 'forge' ? 'forge-view-active' : ''}
          >
            Manifest
          </button>
          <button
            type="button"
            onClick={() => selectedProject && openProject(selectedProject, 'workshop')}
            disabled={!selectedProject}
            className={activeView === 'workshop' ? 'forge-view-active' : ''}
          >
            Compile
          </button>
        </nav>
        <button
          type="button"
          onClick={() => setActiveView('library')}
          className="forge-library-button manifold-avatar"
          aria-label={`Open archive with ${isLoading ? 'saved' : projects.length} figures`}
          title={`Archive (${isLoading ? '...' : projects.length})`}
        >
          {isLoading ? '...' : projects.length}
        </button>
      </header>

      {errors.length > 0 ? <div className="forge-global-error">{errors.join(' ')}</div> : null}

      {activeView === 'forge' ? (
        <section className="forge-tunnel manifold-create">
          <aside className="forge-panel forge-panel-form forge-tunnel-form manifold-prompt-panel">
            <PanelTitle eyebrow="Manifold" title="Geometry is destiny." />
            <form className="forge-form" onSubmit={submitProject}>
              <label className="manifold-command">
                <span>_</span>
                <textarea
                  value={draft.rawPrompt}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      rawPrompt: event.target.value,
                      name: draft.name || deriveFigureName(event.target.value),
                      ipOverrideAccepted: false,
                    })
                  }
                  placeholder="Manifest something."
                  className="forge-input forge-textarea forge-big-textarea manifold-input"
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                      event.currentTarget.form?.requestSubmit();
                    }
                  }}
                />
              </label>

              <div className="forge-scale-choice manifold-scale-choice" aria-label="Object scale">
                {(['tabletop', 'mini', 'six-inch'] as FigureSpec['scale'][]).map((scale) => (
                  <button
                    key={scale}
                    type="button"
                    onClick={() => setDraft({ ...draft, figureScale: scale })}
                    className={draft.figureScale === scale ? 'forge-scale-active' : ''}
                  >
                    {scale === 'tabletop' ? 'Tabletop 28mm' : scaleLabels[scale]}
                  </button>
                ))}
              </div>

              <button disabled={isSaving} className="forge-primary forge-big-button manifold-compile-button">
                {isSaving ? 'ACTUATING...' : 'MANIFEST'}
              </button>
            </form>
          </aside>

          <section className="forge-panel forge-concept-stage manifold-plinth-room">
            <div className="forge-concept-head">
              <PanelTitle
                eyebrow={forgeProject ? 'Hologram' : 'Void'}
                title={forgeProject?.name || draft.name || 'Awaiting thoughtform'}
              />
              {forgeProject ? (
                <button type="button" onClick={searchStyles} disabled={isSearchingStyles} className="forge-secondary manifold-ghost-button">
                  {isSearchingStyles ? 'Scanning...' : 'Rescan'}
                </button>
              ) : null}
            </div>

            <div className="forge-concept-canvas">
              {latestConcept?.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={latestConcept.imageUrl} alt="" />
              ) : (
                <div className="forge-plinth-preview">
                  <div className={`forge-silhouette ${isSaving ? 'manifold-scan-active' : ''}`} />
                  <span>{draftHasContent ? 'Press MANIFEST' : '[_]'}</span>
                </div>
              )}
            </div>

            {forgeProject ? (
              <div className="forge-magic-actions">
                <div className="manifold-telemetry">
                  <span>CONFIDENCE: 99.1%</span>
                  <span>ESTIMATED MASS: {estimateMassGrams(forgeProject)}g</span>
                </div>
                <div className="forge-pill-row" aria-label="Detected figure details">
                  {getDetailPills(forgeProject).map((pill) => (
                    <span key={pill}>{pill}</span>
                  ))}
                </div>

                {styleCandidates.length > 0 ? (
                  <div className="forge-style-strip">
                    {styleCandidates.slice(0, 3).map((style) => (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => setSelectedStyleId(style.id)}
                        className={selectedStyle?.id === style.id ? 'forge-style-chip-active' : ''}
                      >
                        {style.previewImageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={style.previewImageUrl} alt="" />
                        ) : null}
                        <span>{style.name}</span>
                      </button>
                    ))}
                  </div>
                ) : null}

                {styleNotice ? <div className="forge-note">{styleNotice}</div> : null}

                <div className="forge-dual-actions">
                  <button
                    type="button"
                    onClick={generateConcept}
                    disabled={isGeneratingConcept || !selectedStyle}
                    className="forge-secondary manifold-ghost-button"
                  >
                    {isGeneratingConcept ? 'SCANNING...' : 'RE-SCAN'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPreferredProviders((current) => ({ ...current, [forgeProject.id]: 'tencent' }));
                      openProject(forgeProject, 'workshop');
                    }}
                    className="forge-primary manifold-compile-button"
                  >
                    COMPILE TO ATOMS - ${estimateOrderTotal(forgeProject, orderFinish)}
                  </button>
                </div>
              </div>
            ) : (
              <p className="forge-canvas-copy">
                One sentence is enough.
              </p>
            )}
          </section>
        </section>
      ) : null}

      {activeView === 'workshop' ? (
        <section className="forge-tunnel forge-workshop-view manifold-workshop">
          {selectedProject ? (
            <>
              <section className="forge-panel forge-workshop-main">
                <div className="forge-concept-head">
                  <PanelTitle eyebrow="Compile chamber" title={selectedProject.name} />
                  <StatusPill label="Status" value={friendlyStatus(generationStatus)} />
                </div>
                <div className="forge-model-canvas">
                  {artifact ? (
                    <ModelViewer modelUrl={artifact.modelUrl} label="Generated figure STL preview" />
                  ) : (
                    <div className="forge-cube-loader">
                      <div />
                      <span>{isRequestingGeneration ? 'LASER CURING' : 'READY TO COMPILE'}</span>
                    </div>
                  )}
                </div>
              </section>

              <aside className="forge-panel forge-workshop-tools">
                <PanelTitle eyebrow="Atomization" title="Make it real" />
                <div className="forge-pill-row">
                  {getDetailPills(selectedProject).map((pill) => (
                    <span key={pill}>{pill}</span>
                  ))}
                </div>

                <Field label="Size">
                  <select className="forge-input" value={selectedProject.intake.figureSpec?.scale || 'six-inch'} disabled>
                    {figureScales.map((scale) => (
                      <option key={scale} value={scale}>
                        {scaleLabels[scale]}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Material">
                  <select className="forge-input" value={selectedProject.intake.fabricationMethod || 'sla'} disabled>
                    <option value="sla">Smooth resin</option>
                    <option value="fdm">Standard plastic</option>
                  </select>
                </Field>

                <Field label="Finish">
                  <select
                    value={orderFinish}
                    onChange={(event) => setOrderFinish(event.target.value)}
                    className="forge-input"
                  >
                    <option>Paint-ready resin</option>
                    <option>Primed resin</option>
                    <option>Painted display figure</option>
                  </select>
                </Field>

                <button
                  type="button"
                  onClick={requestGeneration}
                  disabled={isRequestingGeneration}
                  className="forge-primary forge-big-button"
                >
                  {isRequestingGeneration
                    ? 'Baking...'
                    : generationStatus === 'queued' || generationStatus === 'running'
                      ? 'Check model'
                      : 'Compile mesh'}
                </button>

                <form className="forge-form" onSubmit={reserveOrder}>
                  <Field label="Email for checkout and tracking">
                    <input
                      value={orderEmail}
                      onChange={(event) => setOrderEmail(event.target.value)}
                      placeholder="you@example.com"
                      className="forge-input"
                    />
                  </Field>
                  <div className="forge-order-total">
                    <span>Estimated total</span>
                    <strong>${estimatedOrderTotal}</strong>
                    <small>Final price is confirmed before payment.</small>
                  </div>
                  <button type="submit" className="forge-primary">
                    Start production
                  </button>
                </form>
                {artifact ? (
                  <a href={artifact.modelUrl} download className="forge-link-button">
                    Download model
                  </a>
                ) : null}
                {orderNotice ? <div className="forge-note">{orderNotice}</div> : null}
              </aside>
            </>
          ) : (
            <div className="forge-panel forge-empty-state">Start a figure first.</div>
          )}
        </section>
      ) : null}

      {activeView === 'library' ? (
        <section className="forge-library-view">
          <div className="forge-library-head">
            <PanelTitle eyebrow="Archive" title="Previous manifolds" />
            <button type="button" onClick={startNewFigure} className="forge-primary">
              New manifold
            </button>
          </div>
          <div className="forge-library-grid">
            {isLoading ? (
              <div className="forge-note">Loading saved figures...</div>
            ) : projects.length === 0 ? (
              <div className="forge-note">No figures yet. Start with a new idea.</div>
            ) : (
              projects.map((project) => (
                <article key={project.id} className="forge-library-card">
                  <strong>{project.name}</strong>
                  <p>{project.intake.rawPrompt}</p>
                  <div className="forge-pill-row">
                    {getDetailPills(project).slice(0, 3).map((pill) => (
                      <span key={pill}>{pill}</span>
                    ))}
                  </div>
                  <div className="forge-dual-actions">
                    <button type="button" onClick={() => openProject(project, 'forge')} className="forge-secondary">
                      Open idea
                    </button>
                    <button type="button" onClick={() => openProject(project, 'workshop')} className="forge-primary">
                      Open 3D
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      ) : null}
    </main>
  );
}

function estimateOrderTotal(project: BuildForgeProject, finish: string): number {
  const base = Math.max(49, Math.round(project.packet.costEstimate.totalUsd || 49));
  const finishUpcharge =
    finish === 'Painted display figure' ? 95 : finish === 'Primed resin' ? 18 : 0;
  return base + finishUpcharge + 12;
}

function deriveFigureName(prompt: string): string {
  const words = prompt
    .trim()
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .split(/\s+/)
    .filter((word) => !['a', 'an', 'the', 'with', 'and', 'of', 'in'].includes(word.toLowerCase()))
    .slice(0, 4);
  return words.length > 0 ? words.map((word) => word[0]?.toUpperCase() + word.slice(1)).join(' ') : '';
}

function estimateMassGrams(project: BuildForgeProject): string {
  const scale = project.intake.figureSpec?.scale;
  const mass = scale === 'tabletop' ? 14.8 : scale === 'mini' ? 32.4 : scale === 'one-sixth' ? 218.6 : 86.1;
  return mass.toFixed(1);
}

function prepareDraftForSave(draft: ProjectDraftInput): ProjectDraftInput {
  const extracted = extractFigureDetails(draft.rawPrompt);
  return {
    ...draft,
    figurePose: draft.figurePose || extracted.pose,
    figureAccessories: draft.figureAccessories || extracted.accessories.join(', '),
    figureBaseStyle: draft.figureBaseStyle || extracted.base,
    figureFinishStyle: draft.figureFinishStyle || 'paint-ready resin sculpt with crisp readable forms',
    fabricationMethod: draft.fabricationMethod || 'sla',
    materialPreference: draft.materialPreference || 'SLA resin',
    figureArticulation: draft.figureArticulation || 'static',
    originalityDirection:
      'Use references for scale, pose quality, and display expectations only. Create a new character design.',
  };
}

function extractFigureDetails(prompt: string): { pose: string; accessories: string[]; base: string } {
  const text = prompt.toLowerCase();
  const accessories = [
    ['staff', 'staff'],
    ['sword', 'sword'],
    ['blade', 'blade'],
    ['key', 'key-shaped weapon'],
    ['satchel', 'satchel'],
    ['backpack', 'backpack'],
    ['visor', 'glowing visor'],
    ['poncho', 'poncho'],
    ['cape', 'cape'],
    ['shield', 'shield'],
    ['pistol', 'sidearm'],
    ['rifle', 'rifle'],
  ]
    .filter(([needle]) => text.includes(needle))
    .map(([, label]) => label);

  const pose = text.includes('running')
    ? 'running action pose'
    : text.includes('jump') || text.includes('leap')
      ? 'mid-air action pose'
      : text.includes('sitting')
        ? 'seated display pose'
        : text.includes('confident') || text.includes('hero')
          ? 'confident hero stance'
          : 'standing display pose';

  const base = text.includes('rock') || text.includes('ruin')
    ? 'rocky display base'
    : text.includes('moon') || text.includes('space')
      ? 'crescent display base'
      : 'simple round display base';

  return {
    pose,
    accessories: accessories.length > 0 ? accessories : ['signature accessory'],
    base,
  };
}

function getDetailPills(project: BuildForgeProject): string[] {
  const figure = project.intake.figureSpec;
  return [
    `Pose: ${figure?.pose || 'standing display pose'}`,
    `Accessory: ${figure?.accessories?.[0] || 'signature accessory'}`,
    `Base: ${figure?.baseStyle || 'simple display base'}`,
  ];
}

function friendlyStatus(status: GenerationUiStatus): string {
  const labels: Record<GenerationUiStatus, string> = {
    queued: 'Ready',
    running: 'Making',
    done: 'Ready',
    failed: 'Needs help',
  };
  return labels[status];
}

type GenerationUiStatus = 'queued' | 'running' | 'done' | 'failed';
type ArtifactWithRuntimeStatus = GeneratedArtifact & { status?: unknown };

function getGenerationStatus(artifact?: GeneratedArtifact): GenerationUiStatus {
  if (!artifact) return 'queued';

  const artifactStatus = String((artifact as ArtifactWithRuntimeStatus).status || '').toLowerCase();
  const params = artifact.generationParams || {};
  const paramsStatus = String(
    params.status || params.jobStatus || params.lifecycleStatus || params.state || params.phase || ''
  ).toLowerCase();
  const status = paramsStatus || artifactStatus;

  if (['failed', 'error', 'cancelled', 'canceled'].some((value) => status.includes(value))) {
    return 'failed';
  }
  if (['running', 'processing', 'generating', 'in_progress', 'in-progress'].some((value) => status.includes(value))) {
    return 'running';
  }
  if (['queued', 'pending', 'submitted', 'created', 'waiting'].some((value) => status.includes(value))) {
    return 'queued';
  }
  if (
    artifact.modelUrl &&
    ['done', 'complete', 'completed', 'succeeded', 'success', 'generated', 'demo'].some((value) =>
      status.includes(value)
    )
  ) {
    return 'done';
  }

  return artifact.modelUrl ? 'done' : 'queued';
}

function PanelTitle({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="forge-panel-title">
      <span>{eyebrow}</span>
      <h2>{title}</h2>
    </div>
  );
}

function StatusPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="forge-status-pill">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Field({ label, helper, children }: { label: string; helper?: string; children: ReactNode }) {
  return (
    <label className="forge-field">
      <span>{label}</span>
      {helper ? <small>{helper}</small> : null}
      {children}
    </label>
  );
}
