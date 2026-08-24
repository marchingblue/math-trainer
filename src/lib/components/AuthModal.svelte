<script lang="ts">
  import { LoaderCircle, Mail, X } from 'lucide-svelte'
  import { sendOtp, signInWithGoogle, verifyOtp } from '../supabase'
  import { auth } from '../auth.svelte'

  let { open, onClose }: { open: boolean; onClose: () => void } = $props()

  let step = $state<'email' | 'code'>('email')
  let email = $state('')
  let code = $state('')
  let error = $state<string | null>(null)
  let oauthError = $state<string | null>(null)
  let busy = $state(false)
  let emailInput = $state<HTMLInputElement | null>(null)

  // focus na polu e-mail po otwarciu (zamiast autofocus — a11y)
  $effect(() => {
    if (open && step === 'email') emailInput?.focus()
  })

  function reset() {
    step = 'email'
    email = ''
    code = ''
    error = null
    oauthError = null
    busy = false
  }

  async function submitEmail() {
    if (busy) return
    error = null
    const trimmed = email.trim()
    if (!/^\S+@\S+\.\S+$/.test(trimmed)) {
      error = 'Podaj poprawny adres e-mail.'
      return
    }
    busy = true
    const { error: err } = await sendOtp(trimmed)
    busy = false
    if (err) {
      error = err.message
      return
    }
    step = 'code'
  }

  async function submitCode() {
    if (busy) return
    error = null
    busy = true
    const { error: err } = await verifyOtp(email.trim(), code.trim())
    busy = false
    if (err) {
      error = err.message
      return
    }
    reset()
    onClose()
  }

  async function google() {
    if (busy) return
    oauthError = null
    busy = true
    const { error: err } = await signInWithGoogle()
    busy = false
    if (err) oauthError = err.message
  }
</script>  {#if open}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
    role="presentation"
    onclick={(e) => {
      if (e.target !== e.currentTarget) return
      if (!busy) {
        reset()
        onClose()
      }
    }}
    onkeydown={(e) => {
      if (e.key === 'Escape' && !busy) {
        reset()
        onClose()
      }
    }}
  >
    <div
      class="w-full max-w-sm rounded-2xl border border-edge bg-panel p-6 shadow-2xl"
      role="dialog"
      aria-modal="true"
      aria-label="Logowanie"
      tabindex="-1"
    >
      <div class="flex items-center justify-between">
        <h2 class="font-heading text-lg font-semibold text-zinc-100">Zaloguj się</h2>
        <button
          type="button"
          aria-label="Zamknij"
          onclick={() => {
            reset()
            onClose()
          }}
          class="flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-panel-soft hover:text-zinc-200"
        >
          <X class="h-4 w-4" />
        </button>
      </div>
      <p class="mt-1 text-sm text-zinc-500">
        Twoje wyniki będą zapisywane w chmurze i dostępne na każdym urządzeniu.
      </p>

      {#if step === 'email'}
        <form
          class="mt-5 space-y-3"
          onsubmit={(e) => {
            e.preventDefault()
            submitEmail()
          }}
        >
          <label class="block">
            <span class="text-xs font-medium tracking-wider text-zinc-500">E-mail</span>
            <input
              bind:this={emailInput}
              type="email"
              autocomplete="email"
              value={email}
              placeholder="ty@przyklad.pl"
              oninput={(e) => (email = (e.currentTarget as HTMLInputElement).value)}
              class="mt-1 w-full rounded-xl border border-edge bg-panel-soft px-3 py-2.5 text-sm text-zinc-100 outline-none transition-colors focus:border-accent/70"
            />
          </label>
          {#if error}
            <p class="text-xs text-red-400" role="alert">{error}</p>
          {/if}
          <button
            type="submit"
            disabled={busy}
            class="flex w-full items-center justify-center gap-2 rounded-xl bg-accent-strong py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-strong/90 disabled:opacity-60"
          >
            {#if busy}
              <LoaderCircle class="h-4 w-4 animate-spin" />
            {:else}
              <Mail class="h-4 w-4" />
            {/if}
            Wyślij kod
          </button>
        </form>
      {:else}
        <form
          class="mt-5 space-y-3"
          onsubmit={(e) => {
            e.preventDefault()
            submitCode()
          }}
        >
          <label class="block">
            <span class="text-xs font-medium tracking-wider text-zinc-500">
              Kod z e-maila wysłany na <span class="text-zinc-300">{email.trim()}</span>
            </span>
            <input
              type="text"
              inputmode="numeric"
              autocomplete="one-time-code"
              value={code}
              maxlength="6"
              placeholder="000000"
              oninput={(e) => {
                code = (e.currentTarget as HTMLInputElement).value.replace(/\D/g, '').slice(0, 6)
                if (code.length === 6) submitCode()
              }}
              class="mt-1 w-full rounded-xl border border-edge bg-panel-soft px-3 py-2.5 text-center font-mono text-lg tracking-[0.4em] text-zinc-100 outline-none transition-colors focus:border-accent/70"
            />
          </label>
          <p class="text-xs leading-snug text-zinc-500">
            Nie masz kodu? W mailu jest też link do logowania — kliknij go, a wrócisz do aplikacji
            i zalogujesz się automatycznie.
          </p>
          {#if error}
            <p class="text-xs text-red-400" role="alert">{error}</p>
          {/if}
          <button
            type="submit"
            disabled={busy}
            class="flex w-full items-center justify-center gap-2 rounded-xl bg-accent-strong py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-strong/90 disabled:opacity-60"
          >
            {#if busy}<LoaderCircle class="h-4 w-4 animate-spin" />{/if}
            Zaloguj
          </button>
          <button
            type="button"
            onclick={() => {
              step = 'email'
              error = null
            }}
            class="w-full text-center text-xs text-zinc-500 transition-colors hover:text-zinc-300"
          >
            ← zmień adres
          </button>
        </form>
      {/if}

      <div class="my-5 flex items-center gap-3">
        <div class="h-px flex-1 bg-edge"></div>
        <span class="text-[11px] tracking-wider text-zinc-600">lub</span>
        <div class="h-px flex-1 bg-edge"></div>
      </div>

      <button
        type="button"
        onclick={google}
        disabled={busy}
        class="flex w-full items-center justify-center gap-2 rounded-xl border border-edge bg-panel-soft py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:bg-edge disabled:opacity-60"
      >
        {#if busy}<LoaderCircle class="h-4 w-4 animate-spin" />{/if}
        <svg class="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          />
        </svg>
        Kontynuuj z Google
      </button>

      {#if oauthError}
        <p class="mt-3 text-center text-xs text-red-400" role="alert">{oauthError}</p>
      {/if}

      {#if auth.user}
        <p class="mt-4 text-center text-xs text-zinc-500">
          Zalogowano jako <span class="text-zinc-300">{auth.user.email}</span>
        </p>
      {/if}
    </div>
  </div>
{/if}
