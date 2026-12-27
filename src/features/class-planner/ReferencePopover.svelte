<script lang="ts">
  import { tick, onDestroy, type Snippet } from 'svelte'
  let { name, label, children }: {
    name: string; label: string; children: Snippet
  } = $props()

  const id = $props.id()
  let trigger: HTMLButtonElement
  let tip: HTMLSpanElement
  let open = $state(false)
  let pinned = $state(false)
  let timer: ReturnType<typeof setTimeout>

  function position() {
    const anchor = trigger.getBoundingClientRect()
    const { width, height } = tip.getBoundingClientRect()
    const parent = trigger.closest('[popover]')?.getBoundingClientRect()
    let left = anchor.left + (anchor.width - width) / 2
    let top = anchor.bottom + height + 8 <= innerHeight ? anchor.bottom : anchor.top - height
    if (parent && (parent.right + width + 8 <= innerWidth || parent.left >= width + 8)) {
      left = parent.right + width + 8 <= innerWidth ? parent.right : parent.left - width
      top = anchor.top - 12
    }
    tip.style.left = Math.max(8, Math.min(left, innerWidth - width - 8)) + 'px'
    tip.style.top = Math.max(8, Math.min(top, innerHeight - height - 8)) + 'px'
  }

  async function show(pin = false) {
    clearTimeout(timer)
    // Hover must not replace a pinned branch elsewhere in the document.
    if (!pin && [...document.querySelectorAll('[data-pinned]:popover-open')]
      .some(panel => !panel.contains(trigger) && panel !== tip)) return
    if (pin) pinned = true
    open = true
    await tick()
    if (!open || !trigger?.isConnected) return
    if (!tip.matches(':popover-open')) tip.showPopover()
    position()
  }

  function close() {
    clearTimeout(timer)
    if (tip?.matches(':popover-open')) tip.hidePopover()
    open = pinned = false
  }

  function leave() {
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (!pinned && !tip.querySelector('[data-pinned]:popover-open') && !tip.matches(':focus-within')) close()
    }, 300)
  }

  function enter(event: PointerEvent) {
    clearTimeout(timer)
    if (!open && event.pointerType !== 'touch') timer = setTimeout(() => show(), 200)
  }

  // A full library has hundreds of references. Subscribe only while visible.
  $effect(() => {
    if (!open) return
    function onScroll(event: Event) {
      if (event.target instanceof Node && tip.contains(event.target)) return
      close()
    }
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', close)
    }
  })

  onDestroy(() => clearTimeout(timer))
</script>

<span role="presentation" onpointerenter={enter} onpointerleave={leave}>
  <button
    bind:this={trigger}
    aria-haspopup="dialog"
    aria-expanded={open}
    aria-controls={id}
    popovertarget={id}
    onclick={(event) => {
      event.preventDefault()
      if (pinned) close()
      else show(true)
    }}
  >{label}</button><span
    bind:this={tip}
    {id}
    role="dialog"
    aria-label={name}
    popover="auto"
    data-pinned={pinned || undefined}
    onbeforetoggle={(event) => {
      if ((event as ToggleEvent).newState === 'closed') open = pinned = false
    }}
  >
    {#if open}
      {@render children()}
    {/if}
  </span>
</span>

<style>
  button {
    background: none;
    border: none;
    padding: 0;
    color: var(--trait);
    font-weight: bold;
    text-decoration: underline dotted var(--muted);
    text-underline-offset: 3px;
  }

  button:hover, button:focus-visible, button[aria-expanded=true] {
    color: var(--gold);
  }

  [popover] {
    position: fixed;
    inset: auto;
    margin: 0;
    width: min(280px, 100vw - 16px);
    padding: 12px 15px;
    background: var(--inset);
    border: 1px solid var(--border);
    border-radius: 9px;
    box-shadow: 0 6px 24px var(--shadow);
    color: var(--text);
    max-height: calc(100dvh - 16px);
    overflow: auto;
    white-space: pre-line;
    font: 14px/1.5 var(--font-body);
  }

  [data-pinned] { border-color: var(--gold); }

</style>
