import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { MousePointer2, Paintbrush, Hand } from 'lucide-react'
import { IconButton } from './UI'
import { Sidebar } from '../features/Sidebar'
import App from '../app/App'
const meta = { title: 'imagestudio/Редактор', component: App } satisfies Meta<typeof App>
export default meta
type Story = StoryObj<typeof meta>
export const Workspace: Story = {}
function Panel({ initial }: { initial: string }) {
  const [tab, setTab] = useState(initial)
  return (
    <div style={{ width: 292, height: 650, display: 'grid' }}>
      <Sidebar tab={tab} setTab={setTab} openAI={() => {}} editText={() => {}} notify={() => {}} />
    </div>
  )
}
export const Layers: Story = { render: () => <Panel initial="Слои" /> }
export const Channels: Story = { render: () => <Panel initial="Каналы" /> }
function ToolButtons() {
  const [current, setCurrent] = useState(0)
  return (
    <div style={{ padding: 16 }}>
      {[MousePointer2, Paintbrush, Hand].map((I, i) => (
        <IconButton
          key={i}
          icon={I}
          label={['Перемещение', 'Кисть', 'Рука'][i]}
          active={current === i}
          onClick={() => setCurrent(i)}
        />
      ))}
    </div>
  )
}
export const Tools: Story = { render: () => <ToolButtons /> }
