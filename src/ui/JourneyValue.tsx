import React from 'react'
import NumberFlow, { NumberFlowGroup, usePrefersReducedMotion } from '@number-flow/react'

const transformTiming = { duration: 220, easing: 'ease-out' }
const spinTiming = { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
const opacityTiming = { duration: 140, easing: 'ease-out' }

export const JourneyValue = React.memo(function JourneyValue({ value }: { value: string | number }) {
  const reduceMotion = usePrefersReducedMotion()
  const label = String(value)
  const parts = label.split(/(-?\d+(?:\.\d+)?)/u)

  return (
    <span className="journey-value">
      <span className="journey-value-announcement">{label}</span>
      <span aria-hidden="true">
        <NumberFlowGroup>
          {parts.map((part, index) => {
            if (index % 2 === 0) return <React.Fragment key={index}>{part}</React.Fragment>
            const [digits, fraction = ''] = part.replace(/^-/u, '').split('.')

            return (
              <NumberFlow
                key={index}
                value={Number(part)}
                animated={!reduceMotion}
                locales="en-US"
                format={{
                  useGrouping: false,
                  minimumIntegerDigits: digits.startsWith('0') ? digits.length : 1,
                  minimumFractionDigits: fraction.length,
                  maximumFractionDigits: fraction.length,
                }}
                transformTiming={transformTiming}
                spinTiming={spinTiming}
                opacityTiming={opacityTiming}
                trend={label.includes(':') ? 0 : undefined}
              />
            )
          })}
        </NumberFlowGroup>
      </span>
    </span>
  )
})
