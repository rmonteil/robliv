<script lang="ts">
  import { computeStats, type Bar } from '../core/stats'
  import { clearFilters, libraryView } from '../lib/libraryView.svelte'
  import { tab } from '../lib/router.svelte'
  import { library } from '../lib/store.svelte'
  import TopAppBar from './TopAppBar.svelte'

  const s = $derived(computeStats(library.books, library))
  const nf = new Intl.NumberFormat('fr-FR')
  const plural = (n: number, w: string) => `${nf.format(n)} ${w}${n > 1 ? 's' : ''}`

  // Histogramme des ajouts : la valeur du mois survolé ou focalisé s'affiche au-dessus.
  let hover = $state<number | null>(null)
  const monthMax = $derived(Math.max(1, ...s.perMonth.map((m) => m.count)))
  const yearTotal = $derived(s.perMonth.reduce((a, m) => a + m.count, 0))
  const readout = $derived(
    hover === null
      ? `${plural(yearTotal, 'livre')} ajouté${yearTotal > 1 ? 's' : ''} en 12 mois`
      : `${s.perMonth[hover].label} : ${plural(s.perMonth[hover].count, 'livre')}`,
  )

  const UNSET = 'Lieu non précisé'
  const showLocations = $derived(s.byLocation.some((b) => b.label !== UNSET))
  const sections = $derived(
    [
      { title: 'Statut de lecture', bars: s.byStatus as Bar[] },
      ...(s.byOwner.length > 1 ? [{ title: 'Propriétaires', bars: s.byOwner }] : []),
      ...(showLocations
        ? [
            {
              title: 'Où',
              // « Lieu non précisé » en dernier : ce n'est pas un lieu.
              bars: [
                ...s.byLocation.filter((b) => b.label !== UNSET),
                ...s.byLocation.filter((b) => b.label === UNSET),
              ],
            },
          ]
        : []),
      { title: 'Auteurs les plus présents', bars: s.topAuthors },
      { title: 'Séries les plus fournies', bars: s.topSeries },
    ].filter((x) => x.bars.length),
  )
</script>

<TopAppBar back title="Statistiques" />

<section class="page">
  {#if library.ready && s.total === 0}
    <p class="supporting-text">Ajoutez des livres pour voir vos statistiques.</p>
  {:else}
    <div class="tiles">
      <div class="tile">
        <span class="value">{nf.format(s.total)}</span>
        <span class="label">livre{s.total > 1 ? 's' : ''}</span>
        <span class="sub">{plural(s.seriesCount, 'série')}</span>
      </div>
      <div class="tile">
        <span class="value">{s.readPct} %</span>
        <span class="label">lus</span>
        <span class="sub">
          {plural(s.byStatus.find((b) => b.status === 'read')?.count ?? 0, 'livre')}
        </span>
      </div>
      <div class="tile">
        <span class="value">{nf.format(s.pagesRead)}</span>
        <span class="label">pages lues</span>
        <span class="sub">livres lus avec un nombre de pages</span>
      </div>
      <a
        class="tile ripple"
        href="#/"
        onclick={(e) => {
          e.preventDefault()
          clearFilters()
          libraryView.loaned = true
          tab('/')
        }}
      >
        <span class="value">{nf.format(s.loaned)}</span>
        <span class="label">prêté{s.loaned > 1 ? 's' : ''}</span>
        <span class="sub" class:late={s.overdue > 0}>
          {s.overdue ? `${s.overdue} en retard` : 'aucun retard'}
        </span>
      </a>
    </div>

    <h2 class="section-title">Ajouts</h2>
    <p class="readout" aria-live="polite">{readout}</p>
    <div
      class="months"
      role="group"
      aria-label="Ajouts par mois"
      onpointerleave={() => (hover = null)}
    >
      {#each s.perMonth as m, i (m.key)}
        <button
          type="button"
          class="month"
          onclick={() => (hover = i)}
          aria-label="{m.label} : {plural(m.count, 'livre')}"
          class:on={hover === i}
          onpointerenter={() => (hover = i)}
          onfocus={() => (hover = i)}
          onblur={() => (hover = null)}
        >
          <span class="col-wrap">
            <span class="col" style:height="{(m.count / monthMax) * 100}%"></span>
          </span>
          <span class="mlabel">{m.label.slice(0, 1).toUpperCase()}</span>
        </button>
      {/each}
    </div>

    {#each sections as sec (sec.title)}
      {@const max = Math.max(1, ...sec.bars.map((b) => b.count))}
      <h2 class="section-title">{sec.title}</h2>
      <ul class="bars">
        {#each sec.bars as b (b.label)}
          <li>
            <span class="blabel">{b.label}</span>
            <span class="track">
              <span class="bar" style:width="{(b.count / max) * 100}%"></span>
            </span>
            <span class="bvalue">{nf.format(b.count)}</span>
          </li>
        {/each}
      </ul>
    {/each}
    <p class="footnote">Livres des propriétaires affichés sur cet appareil (voir Réglages).</p>
  {/if}
</section>

<style>
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
    gap: 12px;
    margin-top: 8px;
  }
  .tile {
    display: grid;
    gap: 2px;
    padding: 16px;
    border-radius: var(--md-shape-md);
    background: var(--md-surface-container);
    color: var(--md-on-surface);
    text-decoration: none;
  }
  .value {
    font: var(--md-headline-small);
  }
  .label {
    font: var(--md-title-small);
  }
  .sub {
    font: var(--md-body-small);
    color: var(--md-on-surface-variant);
  }
  .sub.late {
    color: var(--md-error);
  }
  .section-title {
    padding-inline: 0;
  }
  .readout {
    margin: 0 0 8px;
    font: var(--md-body-medium);
    color: var(--md-on-surface-variant);
  }
  .months {
    display: grid;
    grid-template-columns: repeat(12, 1fr);
    gap: 4px;
    height: 160px;
    padding-bottom: 4px;
    border-bottom: 1px solid var(--md-outline-variant);
  }
  .month {
    all: unset;
    cursor: default;
    display: grid;
    grid-template-rows: 1fr auto;
    gap: 4px;
    min-width: 0;
    outline-offset: 2px;
    border-radius: var(--md-shape-xs);
  }
  .col-wrap {
    display: flex;
    align-items: flex-end;
    justify-content: center;
  }
  .col {
    width: min(100%, 24px);
    min-height: 2px;
    background: var(--md-primary);
    border-radius: 4px 4px 0 0;
    opacity: 0.85;
    transition: opacity var(--md-dur-short) var(--md-ease);
  }
  .month:focus-visible {
    outline: 2px solid var(--md-primary);
  }
  .month.on .col {
    opacity: 1;
  }
  .months:has(.month.on) .month:not(.on) .col {
    opacity: 0.45;
  }
  .mlabel {
    text-align: center;
    font: var(--md-label-small);
    color: var(--md-on-surface-variant);
  }
  .bars {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 8px;
  }
  .bars li {
    display: grid;
    grid-template-columns: minmax(6rem, 38%) 1fr 3ch;
    align-items: center;
    gap: 12px;
    font: var(--md-body-medium);
  }
  .blabel {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--md-on-surface);
  }
  .track {
    height: 12px;
  }
  .bar {
    display: block;
    height: 100%;
    min-width: 2px;
    background: var(--md-primary);
    border-radius: 0 4px 4px 0;
  }
  .bvalue {
    text-align: right;
    color: var(--md-on-surface-variant);
    font-variant-numeric: tabular-nums;
  }
  .footnote {
    margin: 24px 0;
    font: var(--md-body-small);
    color: var(--md-on-surface-variant);
  }
</style>
