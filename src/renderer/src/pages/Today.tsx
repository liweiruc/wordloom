import {
  CircleAlert,
  FileUp,
  Flame,
  GraduationCap,
  KeyRound,
  PartyPopper,
  RefreshCw
} from 'lucide-react'
import { useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bubo } from '../components/Bubo'
import { StarCount } from '../components/StarCount'
import { Button, Empty, Notice, Page, Panel, StatTile } from '../components/ui'
import { api, errorText } from '../lib/api'
import { t } from '../lib/i18n'
import { useApp } from '../lib/useApp'
import { formatDuration, formatToday, percent } from '../lib/format'
import { useAsync } from '../lib/useAsync'

function GenerationNotice(): React.JSX.Element | null {
  const { enrich, refreshEnrich } = useApp()
  if (!enrich) return null
  if (!enrich.hasApiKey && enrich.pending > 0) {
    return (
      <Notice
        tone="warn"
        icon={<KeyRound size={18} />}
        action={
          <Link to="/settings">
            <Button size="sm">{t('去设置')}</Button>
          </Link>
        }
      >
        {t('有 {n} 个词等待生成词条，需要先在设置里填写 DeepSeek API key。', {
          n: enrich.pending
        })}
      </Notice>
    )
  }
  if (enrich.paused && enrich.lastError) {
    return (
      <Notice
        tone="bad"
        icon={<CircleAlert size={18} />}
        action={
          <Button
            size="sm"
            onClick={async () => {
              await api.enrich.resume()
              await refreshEnrich()
            }}
          >
            {t('继续生成')}
          </Button>
        }
      >
        {t('词条生成已暂停：{error}', { error: errorText(enrich.lastError) })}
      </Notice>
    )
  }
  if (enrich.failed > 0) {
    return (
      <Notice
        tone="warn"
        icon={<CircleAlert size={18} />}
        action={
          <div className="flex gap-2">
            <Link to="/library?status=failed">
              <Button size="sm" variant="ghost">
                {t('查看')}
              </Button>
            </Link>
            <Button
              size="sm"
              icon={<RefreshCw size={14} />}
              onClick={async () => {
                await api.enrich.retryFailed()
                await refreshEnrich()
              }}
            >
              {t('全部重试')}
            </Button>
          </div>
        }
      >
        {t('有 {n} 个词生成失败。', { n: enrich.failed })}
      </Notice>
    )
  }
  return null
}

export default function Today(): React.JSX.Element {
  const navigate = useNavigate()
  const { enrich } = useApp()
  const overview = useAsync(() => api.study.overview(), [])
  const session = useAsync(() => api.study.current(), [])
  const pet = useAsync(() => api.pet.get(), [])
  const { reload } = overview

  // Freshly generated words become new cards: keep the counts current while generation runs.
  useEffect(() => {
    reload()
  }, [enrich?.ready, reload])

  const o = overview.data
  const resuming = session.data && session.data.kind !== 'done'
  const todo = o ? o.dueReviews + o.newAvailable + o.learning : 0

  return (
    <Page>
      <div className="mb-6 flex items-end justify-between">
        <div>
          <div className="text-sm text-ink-2">{formatToday()}</div>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight">{t('复习')}</h1>
        </div>
        <div className="flex items-center gap-4">
          {o && o.streak > 0 && (
            <div className="flex items-center gap-1.5 rounded-lg bg-accent-soft px-3 py-1.5 text-sm font-medium text-accent-text">
              <Flame size={16} />
              {t('连续学习 {n} 天', { n: o.streak })}
            </div>
          )}
          {pet.data?.pet ? (
            <Link to="/wardrobe" title={t('去衣橱')} className="flex items-center gap-2">
              <div className="text-right text-sm">
                <StarCount n={pet.data.stars.balance} size={16} />
                <div className="text-ink-2">
                  {pet.data.studiedToday
                    ? t('{name}今天很开心！', { name: pet.data.pet.name })
                    : t('复习一下，{name}就醒啦', { name: pet.data.pet.name })}
                </div>
              </div>
              <Bubo
                tone={pet.data.pet.tone}
                wear={pet.data.pet.wearing}
                mood={pet.data.studiedToday ? 'idle' : 'sleep'}
                touch={false}
                label={pet.data.pet.name}
                className="-my-3 h-24 w-24"
              />
            </Link>
          ) : (
            pet.data && (
              <Link
                to="/wardrobe"
                className="rounded-lg border border-dashed border-[var(--border)] px-3 py-1.5 text-sm text-ink-2 hover:bg-surface-2 hover:text-ink"
              >
                🫧 {t('领养一只泡泡团子')}
              </Link>
            )
          )}
        </div>
      </div>

      <div className="flex flex-col gap-5">
        <GenerationNotice />

        {o && o.totalWords === 0 ? (
          <Panel>
            <Empty icon={<FileUp size={36} />} title={t('词库还是空的')}>
              {t(
                '先导入一个单词文件（比如词典导出的单词本 txt），Wordloom 会提取单词并自动生成音标、释义和例句。'
              )}
              <div className="mt-4">
                <Button
                  variant="primary"
                  onClick={() => navigate('/import')}
                  icon={<FileUp size={16} />}
                >
                  {t('导入单词')}
                </Button>
              </div>
            </Empty>
          </Panel>
        ) : (
          <Panel>
            <div className="flex items-center gap-8">
              <div className="grid flex-1 grid-cols-3 gap-6">
                <div>
                  <div className="text-xs text-ink-2">{t('待复习')}</div>
                  <div className="mt-1 text-4xl font-semibold">{o?.dueReviews ?? '—'}</div>
                </div>
                <div>
                  <div className="text-xs text-ink-2">{t('新卡')}</div>
                  <div className="mt-1 text-4xl font-semibold">{o?.newAvailable ?? '—'}</div>
                </div>
                <div>
                  <div className="text-xs text-ink-2">{t('学习中')}</div>
                  <div className="mt-1 text-4xl font-semibold">{o?.learning ?? '—'}</div>
                </div>
              </div>
              <div className="flex flex-col items-end gap-2">
                {todo > 0 || resuming ? (
                  <Button
                    variant="primary"
                    size="lg"
                    icon={<GraduationCap size={18} />}
                    onClick={() => navigate('/study')}
                  >
                    {resuming ? t('继续学习') : t('开始学习')}
                  </Button>
                ) : (
                  <div className="flex items-center gap-2 text-sm text-ink-2">
                    <PartyPopper size={18} />
                    {o && o.readyWords === 0
                      ? t('词条还在生成中，稍等一会儿')
                      : t('今天的任务都完成了')}
                  </div>
                )}
              </div>
            </div>
          </Panel>
        )}

        {o && o.totalWords > 0 && (
          <div className="grid grid-cols-4 gap-4">
            <StatTile
              label={t('今天已复习')}
              value={o.reviewedToday}
              sub={t('其中新学 {n} 张', { n: o.newToday })}
            />
            <StatTile label={t('今天首答正确率')} value={percent(o.accuracyToday)} />
            <StatTile label={t('今天学习时长')} value={formatDuration(o.minutesToday * 60_000)} />
            <StatTile
              label={t('词库')}
              value={o.totalWords}
              sub={t('已生成 {n} 个', { n: o.readyWords })}
            />
          </div>
        )}
      </div>
    </Page>
  )
}
