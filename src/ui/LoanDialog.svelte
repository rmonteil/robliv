<script lang="ts">
  import { borrowersOf, fromDateInput, startOfDay, toDateInput } from '../core/loans'
  import type { Loan } from '../core/types'
  import { library } from '../lib/store.svelte'
  import Dialog from './Dialog.svelte'

  /** Saisie d'un prêt : à qui, date du prêt (aujourd'hui par défaut), date de retour facultative. */
  let {
    open = $bindable(false),
    loan,
    title = 'Prêter ce livre',
    onsave,
  }: {
    open: boolean
    loan?: Loan
    title?: string
    onsave: (loan: Loan) => void
  } = $props()

  let to = $state('')
  let since = $state('')
  let due = $state('')
  const borrowers = $derived(borrowersOf(library.allBooks))

  // Pré-remplissage à chaque ouverture.
  $effect(() => {
    if (!open) return
    to = loan?.to ?? ''
    since = toDateInput(loan?.since ?? Date.now())
    due = toDateInput(loan?.due)
  })

  function setDue(days: number) {
    const base = fromDateInput(since) ?? startOfDay(Date.now())
    const d = new Date(base)
    d.setDate(d.getDate() + days)
    due = toDateInput(d.getTime())
  }

  function submit(e: Event) {
    e.preventDefault()
    const name = to.trim()
    if (!name) return
    open = false
    onsave({
      to: name,
      since: fromDateInput(since) ?? startOfDay(Date.now()),
      due: fromDateInput(due),
    })
  }
</script>

<Dialog bind:open {title}>
  <form id="loan-form" class="loan-form" onsubmit={submit}>
    <label class="field">
      <span>Prêté à</span>
      <input
        bind:value={to}
        list="loan-borrowers"
        autocomplete="off"
        autocapitalize="words"
        enterkeyhint="done"
      />
      <datalist id="loan-borrowers">
        {#each borrowers as b (b)}<option value={b}></option>{/each}
      </datalist>
    </label>
    <label class="field">
      <span>Prêté le</span>
      <input type="date" bind:value={since} />
    </label>
    <label class="field">
      <span>À rendre le (facultatif)</span>
      <input type="date" bind:value={due} min={since} />
    </label>
    <div class="quick" role="group" aria-label="Durée du prêt">
      <button type="button" class="chip" onclick={() => setDue(14)}>2 semaines</button>
      <button type="button" class="chip" onclick={() => setDue(30)}>1 mois</button>
      {#if due}
        <button type="button" class="chip" onclick={() => (due = '')}>Sans date</button>
      {/if}
    </div>
    <p class="hint">Sur Android, un rappel s’affiche le jour du retour.</p>
  </form>
  {#snippet actions()}
    <button class="text" onclick={() => (open = false)}>Annuler</button>
    <button class="text" type="submit" form="loan-form" disabled={!to.trim()}>Enregistrer</button>
  {/snippet}
</Dialog>

<style>
  .loan-form {
    display: grid;
    gap: 16px;
  }
  .quick {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: -4px;
  }
  .hint {
    margin: 0;
    font: var(--md-body-small);
    color: var(--md-on-surface-variant);
  }
</style>
