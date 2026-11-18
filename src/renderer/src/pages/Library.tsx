import { BookOpen, RefreshCw, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  WORD_STAGE_LABEL,
  type WordListItem,
  type WordQuery,
  type WordStage,
  type WordStatus
} from '../../../shared/types'
import {
  Badge,
  Button,
  Empty,
  Page,
  PageHeader,
  Panel,
  Select,
  Spinner,
  TextInput
} from '../components/ui'
import { api } from '../lib/api'
import { listName, t, tm } from '../lib/i18n'
import { useApp } from '../lib/useApp'
import { formatDue } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { useDebounced } from '../lib/useDebounced'

const PAGE = 100
// A search the 查词 page could look up when the library has nothing for it.
const LOOKUPABLE = /^[A-Za-z][A-Za-z' .-]*$/

function StatusBadge({ word }: { word: WordListItem }): React.JSX.Element | null {
  if (word.status === 'pending') return <Badge>{t('等待生成')}</Badge>
  if (word.status === 'enriching') return <Badge tone="info">{t('生成中')}</Badge>
  if (word.status === 'failed') {
    return (
      <Badge tone="bad" title={word.error ? tm(word.error) : undefined}>
        {t('生成失败')}
      </Badge>
    )
  }
  return null
}

function Progress({ word }: { word: WordListItem }): React.JSX.Element {
  if (word.senseCount === 0) return <span className="text-ink-3">—</span>
  return (
    <div
      className="flex items-center gap-1"
      title={t('已学 {n} / 已掌握 {m} / 共 {k} 个义项', {
        n: word.reviewedCards,
        m: word.matureCards,
        k: word.senseCount
      })}
    >
      {Array.from({ length: word.senseCount }, (_, i) => (
        <span
          key={i}
          className="inline-block h-2 w-4 rounded-sm"
          style={{
            background:
              i < word.matureCards
                ? 'var(--ord-4)'
                : i < word.reviewedCards
                  ? 'var(--ord-2)'
                  : 'var(--surface-3)'
          }}
        />
      ))}
    </div>
  )
}

export default function Library(): React.JSX.Element {
  const navigate = useNavigate()
  const { enrich, refreshEnrich } = useApp()
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') as WordStatus | null) ?? 'all'
  const stage = (params.get('stage') as WordStage | null) ?? 'all'
  const listParam = params.get('list')
  const listId = listParam ? Number(listParam) : null
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<NonNullable<WordQuery['sort']>>('recent')
  const [limit, setLimit] = useState(PAGE)
  const query = useDebounced(search, 200)

  const lists = useAsync(() => api.lists.all(), [])
  const page = useAsync(
    () => api.words.list({ search: query, status, stage, listId, sort, limit }),
    [query, status, stage, listId, sort, limit]
  )
  const { reload } = page

  useEffect(() => {
    reload()
  }, [enrich?.ready, enrich?.failed, reload])

  const setParam = (key: string, value: string | null): void => {
    const next = new URLSearchParams(params)
    if (value === null || value === 'all') next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
    setLimit(PAGE)
  }
  // The dropdown picks a stage; picking one clears a status filter a link came in with.
  const setStage = (value: string): void => {
    const next = new URLSearchParams(params)
    next.delete('status')
    if (value === 'all' || value === 'failed') next.delete('stage')
    else next.set('stage', value)
    if (value === 'failed') next.set('status', value)
    setParams(next, { replace: true })
    setLimit(PAGE)
  }
  const filtered = status !== 'all' || stage !== 'all'

  const data = page.data
  return (
    <Page wide>
      <PageHeader
        title={t('词库')}
        description={data ? t('共 {n} 个词', { n: data.total }) : undefined}
        actions={
          enrich && enrich.failed > 0 ? (
            <Button
              icon={<RefreshCw size={15} />}
              onClick={async () => {
                await api.enrich.retryFailed()
                await refreshEnrich()
              }}
            >
              {t('重试 {n} 个失败的词', { n: enrich.failed })}
            </Button>
          ) : undefined
        }
      />

      <div className="mb-4 flex items-center gap-3">
        <div className="relative max-w-sm flex-1">
          <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <TextInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('搜索单词或释义（中英文都可以）')}
            className="pl-9"
          />
        </div>
        <Select
          value={listId ?? ''}
          onChange={(e) => setParam('list', e.target.value || null)}
          className="!w-48"
        >
          <option value="">{t('全部词表')}</option>
          {lists.data?.map((l) => (
            <option key={l.id} value={l.id}>
              {t('{name}（{n}）', { name: listName(l.name), n: l.words })}
            </option>
          ))}
        </Select>
        <Select
          value={status !== 'all' ? status : stage}
          onChange={(e) => setStage(e.target.value)}
          className="!w-36"
        >
          <option value="all">{t('全部状态')}</option>
          {(Object.keys(WORD_STAGE_LABEL) as WordStage[]).map((s) => (
            <option key={s} value={s}>
              {t(WORD_STAGE_LABEL[s])}
            </option>
          ))}
          {/* The 今日 page links here to show the words whose generation failed. */}
          {status === 'failed' && <option value="failed">{t('生成失败')}</option>}
        </Select>
        <Select
          value={sort}
          onChange={(e) => setSort(e.target.value as NonNullable<WordQuery['sort']>)}
          className="!w-36"
        >
          <option value="recent">{t('最近导入')}</option>
          <option value="alpha">{t('字母顺序')}</option>
          <option value="due">{t('下次复习')}</option>
        </Select>
      </div>

      <Panel padded={false}>
        {!data ? (
          <div className="p-6">
            {page.error ? (
              <span className="text-bad-ink">{page.error}</span>
            ) : (
              <Spinner label={t('加载中…')} />
            )}
          </div>
        ) : data.items.length === 0 ? (
          <Empty
            icon={<BookOpen size={32} />}
            title={query || filtered || listId ? t('没有符合条件的词') : t('词库还是空的')}
          >
            {!query && !filtered && !listId && (
              <Link to="/import" className="text-accent-text hover:underline">
                {t('去导入单词')}
              </Link>
            )}
            {LOOKUPABLE.test(query.trim()) && (
              <Link
                to={`/lookup?q=${encodeURIComponent(query.trim())}`}
                className="text-accent-text hover:underline"
              >
                {t('用 DeepSeek 查「{word}」', { word: query.trim() })}
              </Link>
            )}
          </Empty>
        ) : (
          <table
            className={`w-full text-sm transition-opacity ${page.loading ? 'opacity-60' : ''}`}
          >
            <thead className="border-b border-[var(--border)] text-left text-xs text-ink-2">
              <tr>
                <th className="px-5 py-2.5 font-medium">{t('单词')}</th>
                <th className="px-3 py-2.5 font-medium">{t('美音')}</th>
                <th className="px-3 py-2.5 font-medium">{t('首个释义')}</th>
                <th className="px-3 py-2.5 font-medium">{t('义项进度')}</th>
                <th className="px-3 py-2.5 font-medium">{t('下次复习')}</th>
                <th className="px-5 py-2.5 font-medium">{t('状态')}</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((w) => (
                <tr
                  key={w.id}
                  onClick={() => navigate(`/words/${w.id}`)}
                  className="cursor-pointer border-b border-[var(--border)] last:border-0 hover:bg-surface-2"
                >
                  <td className="px-5 py-2 font-medium text-ink">{w.headword}</td>
                  <td className="px-3 py-2 text-ink-2">{w.ipaUs}</td>
                  <td
                    className="max-w-[380px] truncate px-3 py-2 text-ink-2"
                    title={w.firstDef ?? undefined}
                  >
                    {w.firstDef ??
                      (w.status === 'failed' ? (
                        <span className="text-bad-ink">{w.error && tm(w.error)}</span>
                      ) : (
                        ''
                      ))}
                  </td>
                  <td className="px-3 py-2">
                    <Progress word={w} />
                  </td>
                  <td className="px-3 py-2 text-ink-2 tabular">
                    {w.nextDue ? formatDue(w.nextDue) : ''}
                  </td>
                  <td className="px-5 py-2">
                    <StatusBadge word={w} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
      {data && data.items.length < data.total && (
        <div className="mt-4 flex justify-center">
          <Button onClick={() => setLimit((n) => n + PAGE)} busy={page.loading}>
            {t('再加载 {n} 个', { n: Math.min(PAGE, data.total - data.items.length) })}
          </Button>
        </div>
      )}
    </Page>
  )
}
