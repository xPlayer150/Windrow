import { memo } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { WeatherSample } from '../../types/weather'

function hourLabel(time: string): string {
  return time.slice(11, 16)
}

/** Hourly snowfall for the next 24 hours, straight from the Open-Meteo response. */
function ForecastChartInner({ hourly }: { hourly: WeatherSample[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={hourly} margin={{ top: 4, right: 4, bottom: 0, left: -24 }}>
        <CartesianGrid vertical={false} stroke="#dde4ec" />
        <XAxis dataKey="time" tickFormatter={hourLabel} tick={{ fontSize: 10, fill: '#4a5868' }} interval={5} tickLine={false} axisLine={false} />
        <YAxis tick={{ fontSize: 10, fill: '#4a5868' }} tickLine={false} axisLine={false} allowDecimals />
        <Tooltip
          formatter={(v) => [`${Number(v).toFixed(1)} cm`, 'Snowfall']}
          labelFormatter={(l) => hourLabel(String(l))}
          contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: '#dde4ec' }}
        />
        <Bar dataKey="snowfallCm" fill="#1f6feb" radius={[2, 2, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export const ForecastChart = memo(ForecastChartInner)
