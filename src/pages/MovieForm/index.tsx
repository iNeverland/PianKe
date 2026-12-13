import { platform } from '@/platform';
import { cloudApi } from '@/lib/cloudApi';
import ActionButton from '@/components/common/ActionButton';
import Panel from '@/components/common/Panel';
import { Input } from '@arco-design/web-react';
import { useState, useEffect, useRef, useMemo } from 'react';
import Modal from '@/components/common/Modal';
import { useBlocker, useLocation, useNavigate, useParams } from 'react-router-dom';
import { getSegmentInputWidth } from '@/lib/segmentInput';
import { parseSegmentText, segmentText } from '@/lib/segmentGroups';
import type { MediaType, ProgressSegment, WatchStatus, Progress, TmdbSearchResult } from '@shared/types/index';
import { showErrorToast, showToast } from '@/components/common/Toast';
import Header from '@/components/layout/Header';
import ErrorState from '@/components/common/ErrorState';
import CustomSelect from '@/components/common/CustomSelect';
import CustomDatePicker from '@/components/common/CustomDatePicker';
import AppIcon from '@/components/common/AppIcon';

// 与 electron/modules/tmdb/service.ts 的 normalizeGenres 输出保持一致：
// TMDB 导入产生的类型都能在这里手动勾选/取消（含剧集类型库复合类型的拆分结果）
const GENRE_OPTIONS = [
  '动作', '冒险', '喜剧', '犯罪',
  '剧情', '家庭', '奇幻', '历史',
  '恐怖', '音乐', '悬疑', '爱情', '科幻', '古装', '真人秀',
  '惊悚', '战争', '西部', '动画', '纪录片',
  '儿童', '新闻', '脱口秀', '肥皂剧', '政治', '电视电影',
];

/**
 * 数字输入的统一收口：空串、非数字（NaN）、越界值都收敛到合法区间。
 * 不做这一步的话 `Number('abc')` 会得到 NaN，JSON 序列化后变成 null 直接发给云端，
 * 用户只会看到一句「保存失败」。
 */
function clampNumber(raw: string, min: number, max: number, fallback: number, decimals = 0): number {
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  return Math.min(max, Math.max(min, rounded));
}

const EMPTY_FORM = {
  title: '',
  titleOriginal: '',
  mediaType: '电影' as MediaType,
  director: '',
  cast: '',
  releaseDate: '',
  country: '',
  genre: [] as string[],
  tags: [] as string[],
  runtime: 0,
  synopsis: '',
  rating: 0,
  status: '想看' as WatchStatus,
  progress: null as Progress | null,
};

/**
 * 脏检查快照。新建和编辑共用同一份字段清单，避免两处 JSON.stringify
 * 字段顺序/内容不一致导致 hasChanges 永远为 true/false。
 */
function formSnapshot(form: typeof EMPTY_FORM): string {
  return JSON.stringify({
    title: form.title,
    titleOriginal: form.titleOriginal,
    mediaType: form.mediaType,
    director: form.director,
    cast: form.cast,
    releaseDate: form.releaseDate,
    country: form.country,
    genre: form.genre,
    tags: form.tags,
    runtime: form.runtime,
    synopsis: form.synopsis,
    rating: form.rating,
    status: form.status,
    progress: form.progress,
  });
}

export default function MovieForm() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isEditing = Boolean(id);

  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [posterBase64, setPosterBase64] = useState<string | undefined>(undefined);
  /** 用户点了「移除」：保存时以 null 明确告诉云端删除海报（undefined 表示不改动）。 */
  const [posterRemoved, setPosterRemoved] = useState(false);
  const [posterExt, setPosterExt] = useState<string>('.jpg');
  const [posterPreview, setPosterPreview] = useState<string | null>(null);
  const [existingPosterUrl, setExistingPosterUrl] = useState<string | null>(null);
  const [isPosterDragging, setIsPosterDragging] = useState(false);
  const [tagInput, setTagInput] = useState('');
  /** 综艺进度条目正在输入的那一格（原文，避免解析结果在打字途中改写输入框）。 */
  const [segmentDraft, setSegmentDraft] = useState<{ index: number; text: string } | null>(null);
  const [loading, setLoading] = useState(isEditing);
  const location = useLocation();
  const saved = useRef(false);
  const [genresExpanded, setGenresExpanded] = useState(false);
  const [initialForm, setInitialForm] = useState<string>(() => formSnapshot(EMPTY_FORM));
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [tmdbQuery, setTmdbQuery] = useState('');
  const [tmdbResults, setTmdbResults] = useState<TmdbSearchResult[]>([]);
  const [tmdbSearching, setTmdbSearching] = useState(false);
  const [tmdbImportingId, setTmdbImportingId] = useState<number | null>(null);
  /** 上次导入的 TMDB 海报路径：海报下载失败时单独重试，不必重跑整次导入。 */
  const [tmdbPosterPath, setTmdbPosterPath] = useState<string | null>(null);
  const [tmdbPosterFailed, setTmdbPosterFailed] = useState(false);
  const [tmdbPosterRetrying, setTmdbPosterRetrying] = useState(false);

  useEffect(() => {
    if (!id) {
      setForm({ ...EMPTY_FORM });
      setInitialForm(formSnapshot(EMPTY_FORM));
      setPosterBase64(undefined);
      setPosterRemoved(false);
      setPosterPreview(null);
      setExistingPosterUrl(null);
      setLoading(false);
      setLoadError(false);
      return;
    }
    setLoading(true);
    setLoadError(false);
    // 编辑另一部影视时同样先清掉旧海报，避免预览串到新记录上。
    setPosterBase64(undefined);
    setPosterRemoved(false);
    setPosterPreview(null);
    setExistingPosterUrl(null);
    (async () => {
      try {
        const movie = await cloudApi.movie.getById(id);
        const loadedForm = {
          title: movie.title,
          titleOriginal: movie.titleOriginal || '',
          mediaType: movie.mediaType,
          director: movie.director,
          cast: (movie.cast || []).join('、'),
          releaseDate: movie.releaseDate,
          country: movie.country,
          genre: movie.genre,
          tags: movie.tags,
          runtime: movie.runtime,
          synopsis: movie.synopsis || '',
          rating: movie.rating,
          status: movie.status,
          progress: movie.progress,
        };
        setForm(loadedForm);
        if (movie.posterPath) {
          // 海报只是表单的辅助预览；token/网络失败不能把整个编辑页踢回首页。
          try {
            const url = await cloudApi.movie.getPosterUrl(id);
            if (url) setExistingPosterUrl(url);
          } catch (err) {
            console.warn('[movie-form] 海报预览加载失败，继续编辑表单', err);
          }
        }
        setInitialForm(formSnapshot(loadedForm));
      } catch (err: any) {
        console.error(err);
        setLoadError(true);
      } finally {
        setLoading(false);
      }
    })();
  }, [id, reloadKey]);

  const hasChanges = useMemo(() => {
    const current = formSnapshot(form);
    return current !== initialForm || posterBase64 !== undefined || posterRemoved || !!tagInput.trim();
  }, [form, initialForm, posterBase64, posterRemoved, tagInput]);

  useEffect(() => {
    if (!loading && location.state?.setupProgress) {
      document.querySelector<HTMLButtonElement>('.episode-section button')?.focus();
    }
  }, [loading, location.state]);

  const blocker = useBlocker(() => !saved.current && (saving || hasChanges));
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!saved.current && (hasChanges || saving)) e.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasChanges, saving]);

  function handleGoBack() {
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate(id ? '/movie/' + id : '/', { replace: true });
  }

  function handlePosterFile(file: File) {
    if (!file.type.startsWith('image/')) {
      showToast('请选择图片文件');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const ext = file.name.includes('.')
        ? `.${file.name.split('.').pop()?.toLowerCase()}`
        : ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }[file.type] || '.jpg');
      if (posterPreview) URL.revokeObjectURL(posterPreview);
      setPosterBase64(dataUrl);
      setPosterExt(ext);
      setPosterPreview(dataUrl);
      setExistingPosterUrl(null);
      setPosterRemoved(false); // 重新选了图，撤销之前的「移除」意图
    };
    reader.onerror = () => showErrorToast('读取图片失败，请重试');
    reader.readAsDataURL(file);
  }

  function handlePosterSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) handlePosterFile(file);
    // 允许再次选择同一张图片。
    e.target.value = '';
  }

  function handlePosterDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsPosterDragging(false);
    const file = Array.from(e.dataTransfer.files).find((item) => item.type.startsWith('image/'));
    if (file) handlePosterFile(file);
    else showToast('请拖入图片文件');
  }

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.matches('input, textarea, [contenteditable="true"]')) return;

      const file = Array.from(e.clipboardData?.files || []).find((item) => item.type.startsWith('image/'));
      if (!file) return;
      e.preventDefault();
      handlePosterFile(file);
      showToast('已粘贴海报');
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, []);

  function handleRemovePoster() {
    if (posterPreview) URL.revokeObjectURL(posterPreview);
    setPosterBase64(undefined);
    setPosterExt('.jpg');
    setPosterPreview(null);
    setExistingPosterUrl(null);
    // 编辑已有海报的影视时才需要通知云端删除；新建时没有可删的东西
    setPosterRemoved(isEditing);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleTmdbSearch() {
    const query = tmdbQuery.trim();
    if (!query) {
      showToast('请输入片名后再搜索');
      return;
    }
    try {
      setTmdbSearching(true);
      setTmdbResults(await platform.tmdb.search(query));
    } catch (err: any) {
      showErrorToast(err.message || 'TMDB 搜索失败');
    } finally {
      setTmdbSearching(false);
    }
  }

  /**
   * 下载并填入 TMDB 海报。
   *
   * 单独成函数是因为海报走的是代理的**回源**链路（服务器先去 image.tmdb.org 取图），
   * 比搜索/详情慢得多，可能超时；失败时要能只重试这一步，而不是重跑整次导入。
   * 返回值只表示成败，错误提示由调用方决定措辞。
   */
  async function applyTmdbPoster(posterPath: string): Promise<boolean> {
    const poster = await platform.tmdb.getPoster(posterPath);
    if (!poster.dataUrl) return false;
    const imageType = poster.dataUrl.match(/^data:image\/([^;]+)/)?.[1];
    const ext = imageType === 'png' ? '.png' : imageType === 'webp' ? '.webp' : '.jpg';
    if (posterPreview && posterPreview.startsWith('blob:')) URL.revokeObjectURL(posterPreview);
    setPosterBase64(poster.dataUrl);
    setPosterExt(ext);
    setPosterPreview(poster.dataUrl);
    setExistingPosterUrl(null);
    setPosterRemoved(false);
    return true;
  }

  async function handleTmdbPosterRetry() {
    if (!tmdbPosterPath) return;
    try {
      setTmdbPosterRetrying(true);
      const ok = await applyTmdbPoster(tmdbPosterPath);
      setTmdbPosterFailed(!ok);
      if (ok) showToast('海报已导入');
      else showErrorToast('海报下载失败，可稍后重试或手动上传');
    } catch (err: any) {
      setTmdbPosterFailed(true);
      showErrorToast(err?.message || '海报下载失败，可稍后重试或手动上传');
    } finally {
      setTmdbPosterRetrying(false);
    }
  }

  async function handleTmdbImport(result: TmdbSearchResult) {
    if ((hasChanges || isEditing) && !window.confirm('导入会覆盖现有的影片信息和集数进度，确定继续吗？')) return;
    try {
      setTmdbImportingId(result.id);
      const details = await platform.tmdb.getDetails(result.mediaType, result.id);
      const progress = details.totalEpisodes
        ? { episode: 0, totalEpisodes: details.totalEpisodes }
        : null;
      setForm((current) => ({
        ...current,
        title: details.title,
        titleOriginal: details.titleOriginal || '',
        mediaType: details.mediaType,
        director: details.director || '',
        cast: details.cast.join('、'),
        releaseDate: details.releaseDate,
        country: details.country,
        genre: details.genre,
        runtime: details.runtime,
        synopsis: details.synopsis,
        rating: details.rating,
        progress,
      }));

      // 基本信息已经填进表单了，海报失败不该把它一起回滚成「导入失败」：
      // 海报走的是更慢的回源链路（服务器先去 TMDB 取图），超时是已知情况。
      setTmdbPosterPath(details.posterPath || null);
      let posterFailed = false;
      if (details.posterPath) {
        try {
          posterFailed = !(await applyTmdbPoster(details.posterPath));
        } catch (err: any) {
          posterFailed = true;
          showErrorToast(err?.message || '海报下载失败，可点击「重试海报」或手动上传');
        }
        if (posterFailed) showErrorToast('海报下载失败，可点击「重试海报」或手动上传');
      }
      setTmdbPosterFailed(posterFailed);
      setTmdbResults([]);
      if (!posterFailed) showToast('已填充 TMDB 信息，请确认后保存');
    } catch (err: any) {
      showErrorToast(err.message || '导入 TMDB 信息失败');
    } finally {
      setTmdbImportingId(null);
    }
  }

  function toggleGenre(g: string) {
    setForm((f) => ({
      ...f,
      genre: f.genre.includes(g) ? f.genre.filter((x) => x !== g) : [...f.genre, g],
    }));
  }

  function addTag() {
    const tag = tagInput.trim();
    if (!tag || form.tags.includes(tag)) return;
    if (tag === '置顶') { showToast('请在想看清单中设置置顶'); return; }
    setForm({ ...form, tags: [...form.tags, tag] });
    setTagInput('');
  }

  function removeTag(tag: string) {
    setForm({ ...form, tags: form.tags.filter((t) => t !== tag) });
  }

  async function handleSave() {
    if (saving) return;
    if (!form.title.trim()) {
      showErrorToast('请先填写标题');
      document.getElementById('form-title')?.focus();
      return;
    }
    if (tagInput.trim() === '置顶') { showToast('请在想看清单中设置置顶'); return; }
    setSaving(true);
    try {
      const movieData = {
        ...form,
        tags: tagInput.trim() ? [...new Set([...form.tags, tagInput.trim()])] : form.tags,
        cast: form.cast ? form.cast.split(/[、,，/]/).map((s: string) => s.trim()).filter(Boolean) : [],
        // null = 显式移除海报，undefined = 不改动（云端据此决定是否发送 poster-）
        posterBase64: posterRemoved ? null : (posterBase64 || undefined),
        posterExt: posterBase64 ? posterExt : undefined,
      };
      if (isEditing && id) {
        await cloudApi.movie.update(id, movieData);
        saved.current = true;
        showToast('更新成功');
        handleGoBack();
      } else {
        const movie = await cloudApi.movie.create(movieData);
        saved.current = true;
        showToast('添加成功');
        navigate(`/movie/${movie.id}`, { replace: true, state: location.state });
      }
    } catch (err: any) {
      showErrorToast(err.message || '保存失败');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div>
        <Header title={isEditing ? '编辑影视' : '添加影视'} subtitle="加载中..." onBack={handleGoBack} />
        <div className="text-text-muted text-sm py-20 text-center">加载中...</div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div>
        <Header title={isEditing ? '编辑影视' : '添加影视'} subtitle="加载失败" onBack={handleGoBack} />
        <ErrorState
          description="无法加载这部影视的资料。请检查网络或登录状态后重试。"
          onRetry={() => setReloadKey((key) => key + 1)}
        />
      </div>
    );
  }

  const shownPoster = posterPreview || existingPosterUrl;

  return (
    <div className="movie-editor" data-unsaved={hasChanges}>
      <div className="editor-scroll" inert={saving}>
        <Header title={isEditing ? '编辑影视' : '添加影视'} onBack={handleGoBack} />

        {/* 两栏布局：左海报 + 右表单 */}
        <div className="form-layout">
          {/* 左栏：海报 */}
          <div className="form-poster-col">
            <div
              className={`form-poster-zone${shownPoster ? ' has-poster' : ''}${isPosterDragging ? ' is-dragging' : ''}`}
              onClick={() => !shownPoster && fileInputRef.current?.click()}
              role={shownPoster ? undefined : 'button'}
              tabIndex={shownPoster ? undefined : 0}
              aria-label={shownPoster ? undefined : '选择海报图片'}
              onKeyDown={(e) => {
                if (!shownPoster && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragEnter={(e) => { e.preventDefault(); setIsPosterDragging(true); }}
              onDragOver={(e) => e.preventDefault()}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsPosterDragging(false);
              }}
              onDrop={handlePosterDrop}
            >
              {shownPoster ? (
                <img src={shownPoster} alt="海报预览" className="form-poster-img" />
              ) : (
                <div className="form-poster-empty">
                  <AppIcon name="image" className="w-12 h-12" />
                  <span>{isPosterDragging ? '松开以上传海报' : '点击或拖入海报'}</span>
                </div>
              )}
            </div>
            {shownPoster && (
              <div className="form-poster-actions">
                <ActionButton type="button" onClick={() => fileInputRef.current?.click()} className="form-poster-btn">更换</ActionButton>
                <ActionButton type="button" onClick={handleRemovePoster} className="form-poster-btn form-poster-btn-danger">移除</ActionButton>
              </div>
            )}
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handlePosterSelect} className="hidden" />
          </div>

          {/* 右栏：表单字段 */}
          <div className="form-fields-col">
            <Panel className="form-section-card import-section">
              <div className="form-section-title">从 TMDB 导入</div>
              <div className="flex gap-2">
                <Input
                  type="search"
                  value={tmdbQuery}
                  onChange={value => setTmdbQuery(value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void handleTmdbSearch(); } }}
                  className="form-input flex-1"
                  placeholder="输入片名，例如：星际穿越"
                  aria-label="搜索 TMDB"
                />
                <ActionButton type="button" onClick={() => void handleTmdbSearch()} disabled={tmdbSearching} className="btn btn-secondary whitespace-nowrap">
                  {tmdbSearching ? '搜索中...' : '搜索'}
                </ActionButton>
              </div>
              {tmdbResults.length > 0 && (
                <div className="tmdb-results mt-3 max-h-64 overflow-y-auto p-1">
                  {tmdbResults.map((result) => (
                    <button
                      key={`${result.mediaType}-${result.id}`}
                      type="button"
                      onClick={() => void handleTmdbImport(result)}
                      disabled={tmdbImportingId !== null}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left bg-transparent border-none cursor-pointer hover:text-accent-text disabled:cursor-wait"
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-medium truncate">{result.title}</span>
                        <span className="block text-xs text-text-muted truncate">{result.titleOriginal || '无原始标题'} · {result.releaseDate.slice(0, 4) || '日期未知'} · {result.mediaType}</span>
                      </span>
                      <span className="text-xs text-text-muted whitespace-nowrap">{tmdbImportingId === result.id ? '导入中...' : `${result.rating || '—'} 分`}</span>
                    </button>
                  ))}
                </div>
              )}
              {tmdbPosterFailed && tmdbPosterPath && (
                <p className="mt-2 text-xs text-text-muted">
                  影视信息已导入，只有海报没下载成功。
                  <button
                    type="button"
                    onClick={() => void handleTmdbPosterRetry()}
                    disabled={tmdbPosterRetrying}
                    className="text-action ml-1 bg-transparent border-none text-accent-text cursor-pointer underline disabled:cursor-wait"
                  >
                    {tmdbPosterRetrying ? '重试中...' : '重试海报'}
                  </button>
                  （也可以手动选择本地海报）
                </p>
              )}
              {!tmdbSearching && tmdbQuery.trim() && tmdbResults.length === 0 && (
                <p className="mt-2 text-xs text-text-muted">搜索后会在此处显示结果。</p>
              )}
            </Panel>

            {/* 基本信息 */}
            <Panel className="form-section-card basic-info-card">
              <div className="form-section-title">基本信息</div>
              <div className="grid grid-cols-2 gap-5">
                <div>
                  <label className="form-label" htmlFor="form-title">标题 *</label>
                  <Input id="form-title" type="text" value={form.title} onChange={value => setForm({ ...form, title: value })} className="form-input" placeholder="例如，星际穿越" />
                </div>
                <div>
                  <label className="form-label" htmlFor="form-title-original">原始标题</label>
                  <Input id="form-title-original" type="text" value={form.titleOriginal} onChange={value => setForm({ ...form, titleOriginal: value })} className="form-input" placeholder="例如，Interstellar" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-5">
                <div>
                  <label className="form-label" htmlFor="form-director">导演</label>
                  <Input id="form-director" type="text" value={form.director} onChange={value => setForm({ ...form, director: value })} className="form-input" placeholder="克里斯托弗·诺兰" />
                </div>
                <div>
                  <label className="form-label">上映日期</label>
                  <CustomDatePicker value={form.releaseDate} onChange={(v) => setForm({ ...form, releaseDate: v })} />
                </div>
              </div>
              <div>
                <label className="form-label" htmlFor="form-cast">主演</label>
                <Input id="form-cast" type="text" value={form.cast} onChange={value => setForm({ ...form, cast: value })} className="form-input" placeholder={'多个主演用 / 号分隔'} />
              </div>
              <div className="grid grid-cols-3 gap-5">
                <div>
                  <label className="form-label">类型</label>
                  <CustomSelect
                    ariaLabel="类型"
                    value={form.mediaType}
                    onChange={(v) => setForm({ ...form, mediaType: v as MediaType })}
                    options={[
                      { label: '电影', value: '电影' },
                      { label: '剧集', value: '剧集' },
                      { label: '纪录片', value: '纪录片' },
                      { label: '综艺', value: '综艺' },
                      { label: '动画', value: '动画' },
                    ]}
                  />
                </div>
                <div>
                  <label className="form-label">状态</label>
                  <CustomSelect
                    ariaLabel="状态"
                    value={form.status}
                    onChange={(v) => {
                      // 只改状态，不再顺手把已看集数清零：那是静默的数据丢失，
                      // 用户改回「在看」也找不回来。
                      setForm({ ...form, status: v as WatchStatus });
                    }}
                    options={[
                      { label: '已看完', value: '已看完' },
                      { label: '追剧中', value: '在看' },
                      { label: '想看', value: '想看' },
                    ]}
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="form-country">国家</label>
                  <Input id="form-country" type="text" value={form.country} onChange={value => setForm({ ...form, country: value })} className="form-input" placeholder="美国 / 英国 / 加拿大" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-5">
                <div>
                  <label className="form-label" htmlFor="form-runtime">{form.progress ? '单集片长' : '片长'}（分钟）</label>
                  <Input id="form-runtime" type="number" min="0" max="10000" value={String(form.runtime || '')} onChange={value => setForm({ ...form, runtime: clampNumber(value, 0, 10000, 0) })} className="form-input" placeholder="169分钟" />
                </div>
                <div>
                  <label className="form-label" htmlFor="form-rating">公众评分（满分 10）</label>
                  <div className="rating-input-wrap">
                    <Input id="form-rating" type="number" step="0.1" min="0" max="10" value={String(form.rating || '')} onChange={value => setForm({ ...form, rating: clampNumber(value, 0, 10, 0, 1) })} className="form-input flex-1" placeholder="9.4" />
                    {form.rating > 0 && (
                      <span className="rating-stars-preview" title={`${form.rating} 分`}>
                        {(() => {
                          const stars = Math.round(form.rating / 2);
                          return Array.from({ length: 5 }, (_, i) => (
                            <AppIcon key={i} name={i < stars ? 'starFill' : 'star'} />
                          ));
                        })()}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </Panel>

            {/* 剧集进度 */}
            <Panel className="form-section-card episode-section">
              <div className="form-section-title">观看进度</div>
              <button type="button" aria-pressed={!!form.progress} className="text-action flex items-center gap-2 cursor-pointer select-none" onClick={() => {
                if (form.progress) {
                  setForm({ ...form, progress: null });
                } else if (form.mediaType === '综艺') {
                  setForm({ ...form, progress: { episode: 0, totalEpisodes: 1, segments: [{ period: '', label: '' }] } });
                } else {
                  setForm({ ...form, progress: { episode: 0, totalEpisodes: 1 } });
                }
              }}>
                <div className={`w-4 h-4 rounded flex items-center justify-center border transition-colors ${form.progress ? 'bg-accent border-accent' : 'border-border'}`}>
                  {form.progress && (
                    <AppIcon name="check" className="w-2.5 h-2.5" />
                  )}
                </div>
                按集记录进度
              </button>
              {form.progress && (() => {
                const p = form.progress!;
                const isVariety = form.mediaType === '综艺';

                if (isVariety) {
                  const segs: ProgressSegment[] = p.segments || [{ period: '', label: '' }];
                  const updateSegs = (next: ProgressSegment[]) => setForm({
                    ...form,
                    progress: { ...p, segments: next, episode: next.filter(s => s.label.trim()).length, totalEpisodes: next.length },
                  });
                  /**
                   * 该行期号的兜底：优先用本行已有期号，其次沿用上一行——这就是「一期里只给
                   * 第一个分段写期号，其余只写后缀」的习惯，在这里一次性落成结构化数据。
                   */
                  const periodFor = (index: number) => segs[index]?.period || segs[index - 1]?.period || '';
                  /** 删掉一格；全删光时保留一个空位，避免出现空的进度列表。 */
                  const removeSeg = (index: number) => {
                    setSegmentDraft(null);
                    const next = segs.filter((_, j) => j !== index);
                    updateSegs(next.length > 0 ? next : [{ period: '', label: '' }]);
                  };
                  return (
                    <div className="mt-4">
                      <label className="form-label">进度条目</label>
                      <p className="text-[11px] text-text-muted mb-2">
                        每期第一个分段写上期号（如「第 1 期上」），同一期后续只写「下」「加更上」即可，期号会自动跟随上一格。
                        期号本身怎么写都行（先导片、特别篇、SP1…），保存后在详情页还能随时改。
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {segs.map((seg, i) => (
                          <div key={i} className="relative group">
                            <input
                              type="text"
                              value={segmentDraft?.index === i ? segmentDraft.text : segmentText(seg)}
                              onChange={(e) => {
                                setSegmentDraft({ index: i, text: e.target.value });
                                const next = [...segs];
                                next[i] = parseSegmentText(e.target.value, periodFor(i));
                                updateSegs(next);
                              }}
                              onBlur={() => setSegmentDraft(null)}
                              className={`min-w-[48px] px-3.5 h-8 text-center text-xs rounded border outline-none focus-visible:outline-none focus-visible:rounded ${seg.label.trim() ? 'bg-accent border-accent text-on-accent' : 'bg-bg-elevated border-border'}`}
                              style={{ width: getSegmentInputWidth(segmentDraft?.index === i ? segmentDraft.text : segmentText(seg)) }}
                              placeholder={`#${i + 1}`}
                            />
                            <button
                              type="button"
                              onClick={() => removeSeg(i)}
                              aria-label={`删除第 ${i + 1} 个分段`}
                              className={`hover-reveal absolute top-0 right-0.5 grid size-5 place-items-center rounded-md text-xs border-none cursor-pointer bg-transparent leading-none ${seg.label.trim() ? 'text-on-accent' : 'text-red'}`}
                            >
                              <AppIcon name="close" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => updateSegs([...segs, { period: segs[segs.length - 1]?.period || '', label: '' }])}
                          className="w-8 h-8 rounded border border-dashed border-border text-text-muted hover:border-accent hover:text-accent-text transition-colors flex items-center justify-center bg-transparent cursor-pointer"
                          aria-label="添加分段"
                        >
                          <AppIcon name="add" className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-2 gap-5 mt-4">
                    <div>
                      <label className="form-label">总集数</label>
                      <Input aria-label="总集数" type="number" min="1" value={String(p.totalEpisodes)} onChange={value => {
                        const total = Math.max(1, Math.floor(Number(value)) || 1);
                        setForm({ ...form, progress: { totalEpisodes: total, episode: Math.min(p.episode, total) } });
                      }} className="form-input" />
                    </div>
                    <div>
                      <label className="form-label">当前集号</label>
                      <Input aria-label="当前集号" type="number" min="0" max={p.totalEpisodes} value={String(p.episode)} onChange={value => {
                        const ep = Math.min(p.totalEpisodes, Math.max(0, Math.floor(Number(value)) || 0));
                        setForm({ ...form, progress: { ...p, episode: ep } });
                      }} className="form-input" />
                    </div>
                  </div>
                );
              })()}
            </Panel>

            {/* 类型标签 */}
            <Panel className="form-section-card">
              <div className="form-section-title">分类标签</div>
              <div className="flex flex-wrap gap-1.5">
                {GENRE_OPTIONS.filter((g, i) => genresExpanded || i < 10 || form.genre.includes(g)).map((g) => (
                  <button key={g} type="button" aria-pressed={form.genre.includes(g)} onClick={() => toggleGenre(g)} className={`tag tag-selectable${form.genre.includes(g) ? ' selected' : ''}`}>
                    <span className="control-text">{g}</span>
                  </button>
                ))}
                <button type="button" className="inline-action" aria-expanded={genresExpanded} onClick={() => setGenresExpanded(!genresExpanded)}>{genresExpanded ? '收起' : '更多分类'}</button>
              </div>
              <div>
                <label className="form-label" htmlFor="new-tag">自定义标签</label>
                <div className="flex gap-2">
                  <input id="new-tag" type="text" value={tagInput} onChange={(e) => setTagInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }} placeholder="输入标签后回车添加" className="form-tag-input" />
                  <ActionButton type="button" onClick={addTag} className="btn btn-secondary btn-sm form-tag-add-btn">添加</ActionButton>
                </div>
              </div>
              {form.tags.some(t => t !== '置顶') && (
                <div className="flex flex-wrap gap-1.5">
                  {form.tags.filter(t => t !== '置顶').map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => removeTag(t)}
                      aria-label={`移除标签 ${t}`}
                      className="tag tag-accent cursor-pointer border-none"
                    >
                      <span className="control-text">{t}</span> <AppIcon name="close" />
                    </button>
                  ))}
                </div>
              )}
            </Panel>

            {/* 简介 */}
            <Panel className="form-section-card">
              <div className="form-section-title">简介</div>
              <Input.TextArea id="form-synopsis" value={form.synopsis} onChange={value => setForm({ ...form, synopsis: value })} rows={4} className="review-textarea resize-none" placeholder="输入影视简介..." aria-label="简介" />
            </Panel>

          </div>
        </div>
      </div>
      <div className="form-actions-bar">
        <span className="mr-auto text-xs text-text-muted" role="status">{hasChanges ? '有未保存的修改' : '带 * 的项目为必填项'}</span>
        <ActionButton onClick={handleGoBack} disabled={saving} className="btn btn-ghost">取消</ActionButton>
        <ActionButton onClick={handleSave} className="btn btn-primary" disabled={saving || !!tmdbImportingId}>{saving ? '保存中…' : isEditing ? '保存修改' : '保存'}</ActionButton>
      </div>
      {blocker.state === 'blocked' && (
        <Modal open title="放弃未保存的修改？" onClose={blocker.reset} width="380px">
          <p className="text-sm text-text-secondary mb-5">离开后，本次填写的内容将丢失。</p>
          <div className="flex gap-3 justify-end">
            <ActionButton onClick={blocker.reset} className="btn btn-secondary">继续编辑</ActionButton>
            <ActionButton onClick={blocker.proceed} disabled={saving} className="btn btn-danger">放弃修改</ActionButton>
          </div>
        </Modal>
      )}
    </div>
  );
}
