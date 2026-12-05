import { ChevronDown } from 'lucide-react'
import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'

export interface RoadOption {
  name: string
  roadClass: string
  segmentCount: number
}

interface RoadComboboxProps {
  options: RoadOption[]
  value: string
  onChange: (name: string) => void
  placeholder?: string
}

const MAX_VISIBLE = 60

/** Searchable road picker. Typing filters the list; only listed roads can be chosen. */
export function RoadCombobox({ options, value, onChange, placeholder = 'Search roads' }: RoadComboboxProps) {
  const [query, setQuery] = useState(value)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const listId = useId()
  const listRef = useRef<HTMLUListElement>(null)

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = q ? options.filter((o) => o.name.toLowerCase().includes(q)) : options
    return filtered.slice(0, MAX_VISIBLE)
  }, [options, query])

  const choose = (option: RoadOption) => {
    onChange(option.name)
    setQuery(option.name)
    setOpen(false)
  }

  const moveTo = (index: number) => {
    setActive(index)
    listRef.current?.children[index]?.scrollIntoView({ block: 'nearest' })
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!open) setOpen(true)
      else moveTo(Math.min(active + 1, matches.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      moveTo(Math.max(active - 1, 0))
    } else if (e.key === 'Enter' && open && matches[active]) {
      e.preventDefault()
      choose(matches[active])
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div className="relative min-w-0 flex-1">
      <input
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && matches[active] ? `${listId}-${active}` : undefined}
        value={query}
        placeholder={placeholder}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
          setOpen(true)
          // Typing clears a previous choice until a listed road is picked.
          if (value) onChange('')
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="h-8 w-full rounded-md border border-ice pl-2 pr-7 text-sm placeholder:text-steel"
      />
      <ChevronDown className="pointer-events-none absolute right-2 top-2 h-4 w-4 text-steel" aria-hidden="true" />
      {open ? (
        <ul
          id={listId}
          ref={listRef}
          role="listbox"
          className="absolute left-0 right-0 top-9 z-20 max-h-56 overflow-y-auto rounded-md border border-ice bg-white py-1 text-sm shadow-md"
        >
          {matches.length === 0 ? (
            <li className="px-2 py-1.5 text-slate">No roads match “{query}”.</li>
          ) : (
            matches.map((o, i) => (
              <li
                key={o.name}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={o.name === value}
                // mousedown keeps focus in the input so blur doesn't close the list first.
                onMouseDown={(e) => {
                  e.preventDefault()
                  choose(o)
                }}
                onMouseEnter={() => setActive(i)}
                className={`flex cursor-pointer items-baseline gap-2 px-2 py-1.5 ${i === active ? 'bg-frost' : ''}`}
              >
                <span className="flex-1 truncate">{o.name}</span>
                <span className="shrink-0 text-xs text-steel">{o.roadClass}</span>
              </li>
            ))
          )}
          {matches.length === MAX_VISIBLE ? <li className="px-2 py-1 text-xs text-steel">Keep typing to narrow the list.</li> : null}
        </ul>
      ) : null}
    </div>
  )
}
