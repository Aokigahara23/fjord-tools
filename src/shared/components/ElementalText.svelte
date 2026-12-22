<script module lang="ts">
  const icons = import.meta.glob<string>('../icons/effects/wiki/*.{png,webp}', {
    eager: true, import: 'default', query: '?url',
  })
  const symbols = { fire: '🔥', ice: '❄', lightning: '⚡', plague: '☣', bleed: '🩸' }
</script>

<script lang="ts">
  import { elementalText } from './elementalText'
  let { text }: { text: string } = $props()
  let parts = $derived(elementalText(text).map(part => ({
    ...part,
    icon: icons[`../icons/effects/wiki/${part.element}.png`]
      ?? icons[`../icons/effects/wiki/${part.element}.webp`],
  })))
</script>

{#each parts as part}
  {#if part.element}
    <span style:color={'var(--' + part.element + ')'}>
      <i aria-hidden="true">
        {#if part.icon}
          <img src={part.icon} alt="" />
        {:else}
          {symbols[part.element]}
        {/if}
      </i>{part.text}
    </span>
  {:else}
    {part.text}
  {/if}
{/each}

<style>
  span {
    font-weight: bold;
  }

  i {
    display: inline-block;
    font-style: normal;
    margin-right: .22em;
    line-height: 1;
  }

  img {
    width: 1.18em;
    height: 1.18em;
    object-fit: contain;
    vertical-align: -.2em;
  }
</style>
