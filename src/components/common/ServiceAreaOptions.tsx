import { memo } from 'react'
import { SERVICE_AREA_GROUPS, SERVICE_AREAS } from '../../data/serviceAreas'

/** Service-area <option>s grouped by Official Plan character-area type. */
export const ServiceAreaOptions = memo(function ServiceAreaOptions({ optionClassName }: { optionClassName?: string }) {
  return (
    <>
      {SERVICE_AREA_GROUPS.map((group) => {
        const areas = SERVICE_AREAS.filter((a) => a.category === group.category)
        if (areas.length === 0) return null
        return (
          <optgroup key={group.category} label={group.label} className={optionClassName}>
            {areas.map((a) => (
              <option key={a.id} value={a.id} className={optionClassName}>
                {a.name}
              </option>
            ))}
          </optgroup>
        )
      })}
    </>
  )
})
