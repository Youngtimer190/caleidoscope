// Tymczasowy test UX pól daty w TaskModal.
import React, { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import TaskModal from './components/TaskModal'
import { UIProvider, useEditor } from './ui'
import { ProjectProvider } from './store'
import './index.css'

function AutoOpenModal() {
  const { editorTask, openEditor } = useEditor()
  useEffect(() => { openEditor({ _new: true }) }, [openEditor])
  return editorTask ? <TaskModal /> : null
}

function TestApp() {
  return (
    <ProjectProvider userId={null}>
      <UIProvider>
        <AutoOpenModal />
      </UIProvider>
    </ProjectProvider>
  )
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <TestApp />
  </React.StrictMode>
)
