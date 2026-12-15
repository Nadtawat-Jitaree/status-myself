"use client"

import React, { useState, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import {
  X,
  FolderKanban,
  Clock,
  CheckCircle2,
  Circle,
  ExternalLink,
  Calendar as CalendarIcon,
  Pin,
  Flag,
  Layers,
} from 'lucide-react'
import type { CalendarProjectTask } from '@/features/projects/actions/projects'

export type TaskModalFilter = 'all' | 'pending' | 'done'

interface CalendarProjectTaskModalProps {
  isOpen: boolean
  dateStr: string // YYYY-MM-DD
  initialStatus?: TaskModalFilter
  tasks: CalendarProjectTask[]
  onClose: () => void
}

const THAI_MONTH_NAMES = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
]

const PRIORITY_RANK: Record<string, number> = {
  high: 0,
  medium: 1,
  low: 2,
}

const PRIORITY_STYLE: Record<string, { label: string; className: string }> = {
  high: {
    label: 'สูง',
    className:
      'bg-red-100 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800/70',
  },
  medium: {
    label: 'ปานกลาง',
    className:
      'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70',
  },
  low: {
    label: 'ต่ำ',
    className:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
}

const STATUS_STYLE: Record<string, { label: string; className: string }> = {
  done: {
    label: 'เสร็จสิ้น',
    className:
      'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70',
  },
  in_progress: {
    label: 'กำลังทำ',
    className:
      'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800/70',
  },
  todo: {
    label: 'รอดำเนินการ',
    className:
      'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70',
  },
}

function formatThaiDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  if (!y || !m || !d) return dateStr
  return `${d} ${THAI_MONTH_NAMES[m - 1]} ${y}`
}

function formatTime(isoStr: string): string {
  const d = new Date(isoStr)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} น.`
}

function formatShortDate(isoStr: string): string {
  const d = new Date(isoStr)
  return `${d.getDate()} ${THAI_MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`
}

export default function CalendarProjectTaskModal({
  isOpen,
  dateStr,
  initialStatus = 'all',
  tasks,
  onClose,
}: CalendarProjectTaskModalProps) {
  const [mounted, setMounted] = useState(false)
  const [activeTab, setActiveTab] = useState<TaskModalFilter>(initialStatus)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    setActiveTab(initialStatus)
  }, [initialStatus, dateStr, isOpen])

  const pendingCount = useMemo(
    () => tasks.filter((t) => t.status !== 'done').length,
    [tasks]
  )
  const doneCount = useMemo(
    () => tasks.filter((t) => t.status === 'done').length,
    [tasks]
  )

  // Filter + Group by Project + Deterministic Sort
  const projectGroups = useMemo(() => {
    const filtered = tasks.filter((t) => {
      if (activeTab === 'pending') return t.status !== 'done'
      if (activeTab === 'done') return t.status === 'done'
      return true
    })

    const groupMap = new Map<
      string,
      {
        project: { id: string; name: string; is_pinned?: boolean }
        tasks: CalendarProjectTask[]
      }
    >()

    filtered.forEach((task) => {
      const proj = task.projects || { id: task.project_id, name: 'โปรเจกต์' }
      let group = groupMap.get(proj.id)
      if (!group) {
        group = { project: proj, tasks: [] }
        groupMap.set(proj.id, group)
      }
      group.tasks.push(task)
    })

    // Sort tasks within each project: priority -> order_index -> created_at
    const groups = Array.from(groupMap.values())
    groups.forEach((group) => {
      group.tasks.sort((a, b) => {
        const pDiff = (PRIORITY_RANK[a.priority] ?? 1) - (PRIORITY_RANK[b.priority] ?? 1)
        if (pDiff !== 0) return pDiff
        if (a.order_index !== b.order_index) return a.order_index - b.order_index
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      })
    })

    // Sort projects: pinned -> task count desc -> project name asc
    groups.sort((a, b) => {
      const pinDiff = Number(Boolean(b.project.is_pinned)) - Number(Boolean(a.project.is_pinned))
      if (pinDiff !== 0) return pinDiff
      if (b.tasks.length !== a.tasks.length) return b.tasks.length - a.tasks.length
      return a.project.name.localeCompare(b.project.name, 'th')
    })

    return groups
  }, [tasks, activeTab])

  if (!mounted || !isOpen) return null

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex flex-col max-h-[90vh] w-full max-w-2xl rounded-3xl border bg-card shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b px-4 py-3 sm:px-6 sm:py-4 bg-muted/30">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <FolderKanban className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] sm:text-xs font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                  งานในโปรเจกต์
                </span>
                <span className="text-xs text-muted-foreground">
                  {tasks.length} รายการ
                </span>
              </div>
              <h2 className="text-sm sm:text-base font-bold text-foreground mt-0.5">
                {formatThaiDate(dateStr)}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full border bg-background text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1.5 border-b px-4 py-2.5 sm:px-6 bg-background/60 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors shrink-0 ${
              activeTab === 'all'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>ทั้งหมด</span>
            <span className="rounded-full bg-black/10 dark:bg-white/15 px-1.5 py-0.2 text-[10px]">
              {tasks.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pending')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors shrink-0 ${
              activeTab === 'pending'
                ? 'bg-amber-500 text-white shadow-xs'
                : 'bg-amber-50 text-amber-700 border border-amber-200/70 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>งานค้าง</span>
            <span className="rounded-full bg-black/10 dark:bg-white/15 px-1.5 py-0.2 text-[10px]">
              {pendingCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('done')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors shrink-0 ${
              activeTab === 'done'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200/70 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>เสร็จสิ้น</span>
            <span className="rounded-full bg-black/10 dark:bg-white/15 px-1.5 py-0.2 text-[10px]">
              {doneCount}
            </span>
          </button>
        </div>

        {/* Body: Project Groups */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {projectGroups.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground mb-3">
                <FolderKanban className="h-6 w-6" />
              </div>
              <p className="text-sm font-semibold text-foreground">
                {activeTab === 'pending'
                  ? 'ไม่มีงานค้างที่เพิ่มในวันนี้'
                  : activeTab === 'done'
                  ? 'ไม่มีงานที่เสร็จสิ้นในวันนี้'
                  : 'ไม่มี Task โปรเจกต์ที่เพิ่มในวันนี้'}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                ลองสลับแท็บด้านบนหรือเลือกวันอื่นในปฏิทิน
              </p>
            </div>
          ) : (
            projectGroups.map((group) => (
              <div
                key={group.project.id}
                className="rounded-2xl border bg-background/60 overflow-hidden shadow-xs"
              >
                {/* Project Header */}
                <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-4 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <FolderKanban className="h-4 w-4 shrink-0 text-primary" />
                    <h3 className="text-sm font-bold text-foreground truncate">
                      {group.project.name}
                    </h3>
                    {group.project.is_pinned && (
                      <span
                        title="โปรเจกต์ที่ปักหมุด"
                        className="inline-flex items-center text-amber-500 shrink-0"
                      >
                        <Pin className="h-3.5 w-3.5 fill-amber-500" />
                      </span>
                    )}
                    <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                      {group.tasks.length} งาน
                    </span>
                  </div>

                  <Link
                    href={`/system/projects/${group.project.id}`}
                    className="inline-flex items-center gap-1 rounded-lg border bg-card px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-primary hover:text-primary-foreground hover:border-primary transition-colors shrink-0"
                  >
                    <span>เปิดโปรเจกต์</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>

                {/* Task List */}
                <div className="divide-y divide-border/50">
                  {group.tasks.map((task) => {
                    const isDone = task.status === 'done'
                    const isInProgress = task.status === 'in_progress'
                    const statusStyle = STATUS_STYLE[task.status] || STATUS_STYLE.todo
                    const priorityStyle =
                      PRIORITY_STYLE[task.priority] || PRIORITY_STYLE.medium

                    return (
                      <div
                        key={task.id}
                        className={`p-3.5 sm:px-4 transition-colors ${
                          isDone ? 'bg-muted/20' : 'hover:bg-muted/20'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="mt-0.5 shrink-0">
                            {isDone ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                            ) : isInProgress ? (
                              <Clock className="h-4 w-4 text-blue-500" />
                            ) : (
                              <Circle className="h-4 w-4 text-amber-500" />
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p
                                className={`text-sm font-semibold break-words ${
                                  isDone
                                    ? 'line-through text-muted-foreground'
                                    : 'text-foreground'
                                }`}
                              >
                                {task.title}
                              </p>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${priorityStyle.className}`}
                                >
                                  <Flag className="h-2.5 w-2.5" />
                                  {priorityStyle.label}
                                </span>
                                <span
                                  className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${statusStyle.className}`}
                                >
                                  {statusStyle.label}
                                </span>
                              </div>
                            </div>

                            {task.description && (
                              <p className="mt-1 text-xs text-muted-foreground whitespace-pre-line break-words">
                                {task.description}
                              </p>
                            )}

                            <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                เพิ่มเมื่อ {formatTime(task.created_at)}
                              </span>

                              {task.due_date && (
                                <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium">
                                  <CalendarIcon className="h-3 w-3" />
                                  กำหนดส่ง {formatShortDate(task.due_date)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )

  return createPortal(modalContent, document.body)
}
