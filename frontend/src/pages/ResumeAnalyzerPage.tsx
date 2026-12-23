import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { 
  FileText, Upload, X, CheckCircle2, CheckCircle, AlertCircle, FileType, Trash2, RotateCw, Download, 
  User, Mail, Phone, Github, Linkedin, Globe, GraduationCap, Award, Code, Briefcase, 
  Target, Brain, TrendingUp, Star, ExternalLink, Sparkles, Wand2, Copy, Check, 
  ArrowRight, Layers, FileCheck, HelpCircle, ChevronDown, ChevronUp,
  Flame, ShieldCheck, Zap, Building2, MapPin, DollarSign, Search, Filter, ArrowUpRight, Compass
} from 'lucide-react';
import api from '../services/api';

export const ResumeAnalyzerPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const urlJobId = searchParams.get('jobId');
  const urlTab = searchParams.get('tab');

  // Primary Tabs:
  // 'tailor' (Phase 3: AI Resume Tailor & ATS PDF Generator)
  // 'match-feed' (Phase 1: Internal Platform Auto-Match & 1-Click Apply)
  // 'external' (Phase 2: Live External Opportunities Feed)
  // 'scanner' (Resume ATS Scanner)
  const [activeTab, setActiveTab] = useState<'tailor' | 'match-feed' | 'external' | 'scanner'>(
    (urlTab === 'match-feed' || urlTab === 'external' || urlTab === 'scanner') ? urlTab : 'tailor'
  );

  // ─────────────────────────────────────────────────────────────
  // TAB 1: AI RESUME TAILOR & OPTIMIZER STATE
  // ─────────────────────────────────────────────────────────────
  const [jobs, setJobs] = useState<any[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState<string>(urlJobId || '');
  const [isCustomJob, setIsCustomJob] = useState(false);
  const [customJobTitle, setCustomJobTitle] = useState('');
  const [customJobDescription, setCustomJobDescription] = useState('');
  const [showFullJobDesc, setShowFullJobDesc] = useState(false);

  // Resume state for tailoring
  const [myResume, setMyResume] = useState<any>(null);
  const [loadingMyResume, setLoadingMyResume] = useState(false);
  const [useCustomResumeText, setUseCustomResumeText] = useState(false);
  const [customResumeText, setCustomResumeText] = useState('');

  // Tailor execution & result state
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizationError, setOptimizationError] = useState<string | null>(null);
  const [tailoredResult, setTailoredResult] = useState<any | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // ─────────────────────────────────────────────────────────────
  // TAB 2: RESUME SCANNER & UPLOAD STATE (PRESERVED)
  // ─────────────────────────────────────────────────────────────
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [parsed, setParsed] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load public jobs and candidate resume on mount
  useEffect(() => {
    const fetchData = async () => {
      setLoadingJobs(true);
      setLoadingMyResume(true);
      try {
        const [jobsRes, resumeRes] = await Promise.allSettled([
          api.get('/jobs/public'),
          api.get('/resume/my-resume')
        ]);

        if (jobsRes.status === 'fulfilled' && jobsRes.value?.data) {
          setJobs(jobsRes.value.data);
          if (urlJobId) {
            setSelectedJobId(urlJobId);
            setActiveTab('tailor');
          } else if (jobsRes.value.data.length > 0 && !selectedJobId) {
            setSelectedJobId(jobsRes.value.data[0].id);
          }
        }

        if (resumeRes.status === 'fulfilled' && resumeRes.value?.data) {
          setMyResume(resumeRes.value.data);
        }
      } catch (err) {
        console.warn('Error loading initial tailor data:', err);
      } finally {
        setLoadingJobs(false);
        setLoadingMyResume(false);
      }
    };

    fetchData();
  }, [urlJobId]);

  // ─────────────────────────────────────────────────────────────
  // PHASE 3: ATS-OPTIMIZED PDF GENERATOR (ReportLab)
  // ─────────────────────────────────────────────────────────────
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const handleDownloadTailoredPdf = async () => {
    if (!tailoredResult) return;
    setDownloadingPdf(true);
    try {
      const payload = {
        job_title: tailoredResult.job_title || 'Target Role',
        company_name: selectedJobObj?.company_name || '',
        tailored_summary: tailoredResult.tailored_summary || '',
        matching_keywords: tailoredResult.matching_keywords || [],
        bullet_point_rewrites: tailoredResult.bullet_point_rewrites || [],
        match_score: tailoredResult.match_score || 90.0,
        candidate_name: myResume?.candidate_name || myResume?.name || '',
        email: myResume?.email || '',
        phone: myResume?.phone || '',
        location: myResume?.location || '',
        linkedin_url: myResume?.linkedin || '',
        github_url: myResume?.github || '',
        portfolio_url: myResume?.portfolio || '',
        resume_id: myResume?.resume_id || myResume?.id
      };

      const res = await api.post('/resume/generate-tailored-pdf', payload, {
        responseType: 'blob'
      });

      const blob = new Blob([res.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const safeTitle = (payload.job_title || 'Tailored_Resume').replace(/[^a-zA-Z0-9]/g, '_');
      link.download = `SmartHire_ATS_Tailored_${safeTitle}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error('Error generating ATS PDF:', err);
      alert('Failed to generate ATS PDF resume. Please try again.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  // ─────────────────────────────────────────────────────────────
  // PHASE 1: INTERNAL PLATFORM AUTO-MATCH & 1-CLICK APPLY
  // ─────────────────────────────────────────────────────────────
  const [matchFeed, setMatchFeed] = useState<any[]>([]);
  const [loadingMatchFeed, setLoadingMatchFeed] = useState(false);
  const [matchFeedMeta, setMatchFeedMeta] = useState<any>(null);
  const [tailorApplyingJobId, setTailorApplyingJobId] = useState<string | null>(null);
  const [applySuccessData, setApplySuccessData] = useState<any | null>(null);

  const fetchMatchFeed = async () => {
    setLoadingMatchFeed(true);
    try {
      const res = await api.get('/jobs/match-feed');
      if (res.data?.matches) {
        setMatchFeed(res.data.matches);
        setMatchFeedMeta(res.data);
      }
    } catch (err) {
      console.warn('Error fetching match feed:', err);
    } finally {
      setLoadingMatchFeed(false);
    }
  };

  const handle1ClickTailorAndApply = async (jobId: string) => {
    setTailorApplyingJobId(jobId);
    setApplySuccessData(null);
    try {
      const res = await api.post(`/jobs/${jobId}/tailor-and-apply`, {});
      if (res.data?.success) {
        setApplySuccessData(res.data);
        setMatchFeed(prev => prev.map(m => m.job_id === jobId ? { 
          ...m, 
          has_applied: true, 
          application_status: res.data.status, 
          match_score: res.data.tailored_score 
        } : m));
      }
    } catch (err: any) {
      const msg = err.response?.data?.detail || 'Failed to auto-tailor and apply for job.';
      alert(msg);
    } finally {
      setTailorApplyingJobId(null);
    }
  };

  // ─────────────────────────────────────────────────────────────
  // PHASE 2: EXTERNAL LIVE OPPORTUNITIES FEED (JSearch & Catalog)
  // ─────────────────────────────────────────────────────────────
  const [externalJobs, setExternalJobs] = useState<any[]>([]);
  const [loadingExternalJobs, setLoadingExternalJobs] = useState(false);
  const [externalQuery, setExternalQuery] = useState('');
  const [externalLocation, setExternalLocation] = useState('All');
  const [externalRemoteOnly, setExternalRemoteOnly] = useState(false);

  const fetchExternalJobs = async (q?: string, loc?: string, remote?: boolean) => {
    setLoadingExternalJobs(true);
    try {
      const params = new URLSearchParams();
      const qVal = q !== undefined ? q : externalQuery;
      const locVal = loc !== undefined ? loc : externalLocation;
      const remoteVal = remote !== undefined ? remote : externalRemoteOnly;

      if (qVal.trim()) params.set('query', qVal.trim());
      if (locVal && locVal !== 'All') params.set('location', locVal);
      if (remoteVal) params.set('remote_only', 'true');
      params.set('limit', '20');

      const res = await api.get(`/jobs/external?${params.toString()}`);
      if (res.data?.jobs) {
        setExternalJobs(res.data.jobs);
      }
    } catch (err) {
      console.warn('Error fetching external jobs:', err);
    } finally {
      setLoadingExternalJobs(false);
    }
  };

  const handleSelectExternalJobForTailor = (job: any) => {
    setIsCustomJob(true);
    setCustomJobTitle(`${job.title} at ${job.company}`);
    setCustomJobDescription(
      `${job.title}\nCompany: ${job.company}\nLocation: ${job.location}\nSalary: ${job.salary_range || 'Competitive'}\n\nJob Description:\n${job.description || ''}\n\nRequired Skills: ${(job.required_skills || []).join(', ')}`
    );
    setActiveTab('tailor');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Tab switch listener
  useEffect(() => {
    if (activeTab === 'match-feed') {
      fetchMatchFeed();
    } else if (activeTab === 'external') {
      fetchExternalJobs();
    }
  }, [activeTab]);

  // Copy helper with visual feedback
  const handleCopy = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((curr) => (curr === key ? null : curr));
    }, 2200);
  };

  // Run AI Tailor & Optimization
  const handleRunTailor = async () => {
    setOptimizationError(null);
    setIsOptimizing(true);
    setTailoredResult(null);

    try {
      const payload: any = {};

      if (isCustomJob) {
        if (!customJobDescription.trim()) {
          setOptimizationError('Please paste or enter a target job description.');
          setIsOptimizing(false);
          return;
        }
        payload.job_title = customJobTitle.trim() || 'Custom Job Position';
        payload.job_description = customJobDescription.trim();
      } else {
        if (!selectedJobId) {
          setOptimizationError('Please select a job requisition to match against.');
          setIsOptimizing(false);
          return;
        }
        payload.job_id = selectedJobId;
      }

      if (useCustomResumeText) {
        if (!customResumeText.trim()) {
          setOptimizationError('Please provide custom resume text or uncheck the custom resume option.');
          setIsOptimizing(false);
          return;
        }
        payload.custom_resume_text = customResumeText.trim();
      }

      const res = await api.post('/resume/tailor-and-optimize', payload);
      setTailoredResult(res.data);
    } catch (err: any) {
      const detail = err.response?.data?.detail;
      let msg = 'Failed to tailor resume. Please check inputs and try again.';
      if (typeof detail === 'string') msg = detail;
      else if (err.message) msg = err.message;
      setOptimizationError(msg);
    } finally {
      setIsOptimizing(false);
    }
  };

  // ─────────────────────────────────────────────────────────────
  // SCANNER HANDLERS (PRESERVED)
  // ─────────────────────────────────────────────────────────────
  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') setDragActive(true);
    else if (e.type === 'dragleave') setDragActive(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const dropped = e.dataTransfer.files;
    if (dropped.length > 0) {
      validateAndSetFile(dropped[0]);
    }
  }, []);

  const validateAndSetFile = (f: File) => {
    const validTypes = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    const validExtensions = ['.pdf', '.docx'];
    const ext = f.name.substring(f.name.lastIndexOf('.')).toLowerCase();
    
    if (!validTypes.includes(f.type) && !validExtensions.includes(ext)) {
      setError('Only PDF and DOCX files are supported.');
      return;
    }
    if (f.size > 10 * 1024 * 1024) {
      setError('File size must be under 10MB.');
      return;
    }
    setFile(f);
    setError(null);
    setParsed(null);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) validateAndSetFile(selected);
  };

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    setUploadProgress(0);
    setError(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await api.post('/uploads/resume', formData, {
        onUploadProgress: (progressEvent) => {
          const percent = progressEvent.total ? Math.round((progressEvent.loaded * 100) / progressEvent.total) : 0;
          setUploadProgress(percent);
        }
      });
      setParsed(res.data);
      // Also update myResume state so tailor immediately picks it up
      try {
        const updated = await api.get('/resume/my-resume');
        if (updated.data) setMyResume(updated.data);
      } catch (e) {
        // silent
      }
    } catch (err: any) {
      const detail = err.response?.data?.detail;
      let msg = 'Failed to analyze resume. Please try again.';
      if (typeof detail === 'string') {
        msg = detail;
      } else if (Array.isArray(detail) && detail.length > 0) {
        msg = detail.map((d: any) => d.msg || d.detail || JSON.stringify(d)).join(', ');
      } else if (err.message) {
        msg = err.message;
      }
      setError(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = () => {
    setFile(null);
    setParsed(null);
    setError(null);
    setUploadProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleReplace = () => {
    handleRemove();
    fileInputRef.current?.click();
  };

  const InfoRow = ({ icon: Icon, label, value, isLink }: { icon: any; label: string; value: string; isLink?: boolean }) => (
    <div className="flex items-center gap-3 py-2.5 border-b border-slate-50 dark:border-slate-800 last:border-0">
      <Icon className="w-4 h-4 text-indigo-500 shrink-0" />
      <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider w-28 shrink-0">{label}</span>
      {isLink ? (
        <a href={value.startsWith('http') ? value : `https://${value}`} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline truncate flex items-center gap-1">
          {value} <ExternalLink className="w-3 h-3" />
        </a>
      ) : (
        <span className="text-xs font-semibold text-brand-ink dark:text-slate-200 truncate">{value}</span>
      )}
    </div>
  );

  const selectedJobObj = jobs.find((j) => j.id === selectedJobId);

  return (
    <>
      <main className="p-6 lg:p-10 max-w-7xl mx-auto w-full space-y-8">
        
        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl lg:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                AI Resume Tailor & Optimizer
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 text-[10px] font-extrabold uppercase tracking-wider border border-violet-200 dark:border-violet-800">
                Instant Match
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-1">
              Match candidate resumes against any posted job with instant ATS scoring, keyword gap analysis, and tailored bullet point rewrites.
            </p>
          </div>

          {/* Tab Switcher */}
          <div className="inline-flex flex-wrap p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl border border-stoneBorder dark:border-slate-700 self-start md:self-auto gap-1">
            <button
              onClick={() => setActiveTab('tailor')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all ${
                activeTab === 'tailor'
                  ? 'bg-white dark:bg-slate-900 text-brand-primary dark:text-indigo-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              AI Job Tailor
            </button>
            <button
              onClick={() => setActiveTab('match-feed')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all ${
                activeTab === 'match-feed'
                  ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              AI Match Feed (1-Click Apply)
              {matchFeed.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-[10px] font-black">
                  {matchFeed.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('external')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all ${
                activeTab === 'external'
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5 text-emerald-500" />
              External Opportunities
            </button>
            <button
              onClick={() => setActiveTab('scanner')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all ${
                activeTab === 'scanner'
                  ? 'bg-white dark:bg-slate-900 text-brand-primary dark:text-indigo-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Resume ATS Scanner
            </button>
          </div>
        </div>

        {/* ─────────────────────────────────────────────────────────────
            TAB 1: AI RESUME TAILOR & OPTIMIZER CONTENT
            ───────────────────────────────────────────────────────────── */}
        {activeTab === 'tailor' && (
          <div className="space-y-8">
            
            {/* Top Config Grid: Job Selection & Resume Source */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              
              {/* Card 1: Target Position Selection */}
              <div className="card-luxury p-6 space-y-4 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <Briefcase className="w-4 h-4 text-indigo-500" />
                      <h2 className="text-xs font-extrabold text-brand-ink dark:text-white uppercase tracking-wider">
                        1. Target Job Requisition
                      </h2>
                    </div>
                    <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl">
                      <button
                        onClick={() => setIsCustomJob(false)}
                        className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all ${
                          !isCustomJob
                            ? 'bg-white dark:bg-slate-700 text-brand-ink dark:text-white shadow-xs'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        Platform Jobs ({jobs.length})
                      </button>
                      <button
                        onClick={() => setIsCustomJob(true)}
                        className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all ${
                          isCustomJob
                            ? 'bg-white dark:bg-slate-700 text-brand-ink dark:text-white shadow-xs'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        Custom JD
                      </button>
                    </div>
                  </div>

                  {!isCustomJob ? (
                    <div className="space-y-3 pt-3">
                      <div>
                        <label className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                          Select Posted Job Requisition
                        </label>
                        <select
                          value={selectedJobId}
                          onChange={(e) => setSelectedJobId(e.target.value)}
                          className="w-full p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          {jobs.length === 0 ? (
                            <option value="">No published jobs found</option>
                          ) : (
                            jobs.map((job) => (
                              <option key={job.id} value={job.id}>
                                {job.title} — {job.company_name || 'Enterprise'} ({job.location || 'Remote'})
                              </option>
                            ))
                          )}
                        </select>
                      </div>

                      {/* Selected Job Card Preview */}
                      {selectedJobObj && (
                        <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black text-brand-ink dark:text-white">
                              {selectedJobObj.title}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                              {selectedJobObj.company_name || 'Enterprise'}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-2 text-[10px] text-slate-500 dark:text-slate-400 font-semibold">
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-slate-400" /> {selectedJobObj.location || 'Remote'}
                            </span>
                            <span className="flex items-center gap-1">
                              <DollarSign className="w-3 h-3 text-slate-400" /> {selectedJobObj.salary_range || '$120k - $160k'}
                            </span>
                          </div>

                          {/* Skills badges */}
                          {selectedJobObj.skills_required && Array.isArray(selectedJobObj.skills_required) && selectedJobObj.skills_required.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-1">
                              {selectedJobObj.skills_required.slice(0, 5).map((sk: string, i: number) => (
                                <span key={i} className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-bold border border-slate-200 dark:border-slate-600">
                                  {sk}
                                </span>
                              ))}
                              {selectedJobObj.skills_required.length > 5 && (
                                <span className="text-[10px] text-slate-400 font-bold self-center">
                                  +{selectedJobObj.skills_required.length - 5} more
                                </span>
                              )}
                            </div>
                          )}

                          {/* Collapsible description snippet */}
                          {selectedJobObj.description && (
                            <div className="pt-1">
                              <button
                                onClick={() => setShowFullJobDesc(!showFullJobDesc)}
                                className="text-[11px] font-extrabold text-indigo-600 dark:text-indigo-400 flex items-center gap-1 hover:underline"
                              >
                                {showFullJobDesc ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                {showFullJobDesc ? 'Hide Job Description' : 'View Job Description Details'}
                              </button>
                              {showFullJobDesc && (
                                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-2 p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 leading-relaxed whitespace-pre-line max-h-48 overflow-y-auto">
                                  {selectedJobObj.description}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3 pt-3">
                      <div>
                        <label className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                          Target Job Title
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Senior Machine Learning Engineer"
                          value={customJobTitle}
                          onChange={(e) => setCustomJobTitle(e.target.value)}
                          className="w-full p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                          Job Description / Requirements
                        </label>
                        <textarea
                          rows={4}
                          placeholder="Paste requirements, responsibilities, and required tech stack from any job posting..."
                          value={customJobDescription}
                          onChange={(e) => setCustomJobDescription(e.target.value)}
                          className="w-full p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 leading-relaxed"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Card 2: Candidate Resume Source */}
              <div className="card-luxury p-6 space-y-4 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <FileCheck className="w-4 h-4 text-emerald-500" />
                      <h2 className="text-xs font-extrabold text-brand-ink dark:text-white uppercase tracking-wider">
                        2. Candidate Resume Source
                      </h2>
                    </div>
                    {myResume && (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        Active Profile Resume
                      </span>
                    )}
                  </div>

                  {!useCustomResumeText ? (
                    <div className="space-y-3 pt-3">
                      {myResume ? (
                        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                              <FileText className="w-5 h-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-extrabold text-brand-ink dark:text-white truncate">
                                {myResume.file_name || 'Candidate_Resume.pdf'}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                                Candidate: {myResume.personal_information?.full_name || myResume.name || 'Current Profile'}
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-700/60 text-[11px]">
                            <div>
                              <span className="text-slate-400 font-bold block text-[10px] uppercase">Parsed Skills</span>
                              <span className="font-extrabold text-brand-ink dark:text-white">
                                {myResume.skills?.length || 0} skills indexed
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 font-bold block text-[10px] uppercase">Base ATS Score</span>
                              <span className="font-extrabold text-indigo-600 dark:text-indigo-400">
                                {myResume.ats_score ? `${myResume.ats_score}%` : 'Indexed'}
                              </span>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2 text-center">
                          <AlertCircle className="w-6 h-6 text-amber-500 mx-auto" />
                          <p className="text-xs font-bold text-amber-800 dark:text-amber-200">
                            No active uploaded resume found on your profile.
                          </p>
                          <p className="text-[11px] text-amber-700 dark:text-amber-300">
                            Upload your resume in the scanner tab or paste custom resume text below.
                          </p>
                          <button
                            onClick={() => setActiveTab('scanner')}
                            className="px-4 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs transition-colors"
                          >
                            Upload Resume Now
                          </button>
                        </div>
                      )}

                      <div className="pt-2">
                        <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-600 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={useCustomResumeText}
                            onChange={(e) => setUseCustomResumeText(e.target.checked)}
                            className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                          />
                          Paste / Edit Custom Resume Text for this test
                        </label>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3 pt-3">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                          Custom Resume Text / Experience
                        </label>
                        <button
                          onClick={() => setUseCustomResumeText(false)}
                          className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          Use Profile Resume
                        </button>
                      </div>
                      <textarea
                        rows={5}
                        placeholder="Paste your resume sections, work experience bullet points, or skills list here..."
                        value={customResumeText}
                        onChange={(e) => setCustomResumeText(e.target.value)}
                        className="w-full p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 leading-relaxed"
                      />
                    </div>
                  )}
                </div>
              </div>

            </div>

            {/* Error Message */}
            {optimizationError && (
              <div className="flex items-center gap-3 px-5 py-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
                <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />
                <p className="text-xs font-bold text-rose-700 dark:text-rose-300">{optimizationError}</p>
              </div>
            )}

            {/* Action Trigger Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shadow-luxury">
              <div className="space-y-1 text-center sm:text-left">
                <div className="flex items-center gap-2 justify-center sm:justify-start">
                  <Sparkles className="w-4 h-4 text-violet-400" />
                  <span className="text-sm font-black tracking-tight">
                    Ready to Optimize Against Requisition
                  </span>
                </div>
                <p className="text-xs text-slate-300">
                  AI will analyze semantic alignment, keyword density, STAR-format bullet rewrites, and interview preparation.
                </p>
              </div>

              <button
                onClick={handleRunTailor}
                disabled={isOptimizing}
                className="w-full sm:w-auto px-8 py-3.5 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-extrabold text-xs uppercase tracking-wider shadow-lg hover:shadow-indigo-500/25 transition-all flex items-center justify-center gap-2.5 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed shrink-0"
              >
                {isOptimizing ? (
                  <>
                    <RotateCw className="w-4 h-4 animate-spin" />
                    <span>Analyzing & Tailoring...</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4 text-amber-300" />
                    <span>Match & Tailor Resume Now</span>
                  </>
                )}
              </button>
            </div>

            {/* ─────────────────────────────────────────────────────────────
                TAILORED RESULTS PRESENTATION
                ───────────────────────────────────────────────────────────── */}
            {tailoredResult && (
              <div className="space-y-8 animate-fade-in">

                {/* Phase 3 Action Banner: Download ATS Tailored PDF & Instant Apply */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-5 rounded-3xl bg-gradient-to-r from-indigo-900/90 via-violet-900/90 to-slate-900 text-white shadow-luxury border border-indigo-700/50">
                  <div className="space-y-1 text-center sm:text-left">
                    <div className="flex items-center gap-2 justify-center sm:justify-start">
                      <Sparkles className="w-4 h-4 text-amber-300" />
                      <span className="text-sm font-black tracking-tight text-white">
                        ATS-Optimized PDF Ready
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-extrabold uppercase">
                        100% Parsable
                      </span>
                    </div>
                    <p className="text-xs text-indigo-200">
                      Standardized single-column PDF resume generated with targeted keywords, tailored summary & STAR rewrites.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-center sm:justify-end">
                    <button
                      onClick={handleDownloadTailoredPdf}
                      disabled={downloadingPdf}
                      className="px-5 py-2.5 rounded-2xl bg-white hover:bg-slate-100 text-slate-900 font-extrabold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {downloadingPdf ? (
                        <>
                          <RotateCw className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                          <span>Compiling PDF...</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Download ATS Tailored PDF</span>
                        </>
                      )}
                    </button>

                    {!isCustomJob && selectedJobId && (
                      <button
                        onClick={() => handle1ClickTailorAndApply(selectedJobId)}
                        disabled={tailorApplyingJobId === selectedJobId}
                        className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-extrabold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {tailorApplyingJobId === selectedJobId ? (
                          <>
                            <RotateCw className="w-3.5 h-3.5 animate-spin" />
                            <span>Applying...</span>
                          </>
                        ) : (
                          <>
                            <Zap className="w-3.5 h-3.5 text-amber-200" />
                            <span>1-Click Apply to Requisition</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Apply Success Alert */}
                {applySuccessData && (
                  <div className="p-4 rounded-3xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <CheckCircle2 className="w-6 h-6 text-emerald-500 shrink-0" />
                      <div>
                        <p className="text-xs font-black text-emerald-900 dark:text-emerald-200">
                          Application Submitted Successfully! (ATS Score: {applySuccessData.tailored_score}%)
                        </p>
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                          Applied to {applySuccessData.job_title} at {applySuccessData.company_name}. Status: {applySuccessData.status}.
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => navigate('/applications')}
                      className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shrink-0"
                    >
                      View in My Applications
                    </button>
                  </div>
                )}
                
                {/* 1. Score & Executive Verdict Header */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  
                  {/* Gauge Card */}
                  <div className="card-luxury p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col items-center justify-center text-center space-y-2">
                    <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                      Role Match Compatibility
                    </span>
                    <div className="relative flex items-center justify-center">
                      <div className={`text-5xl font-black ${
                        tailoredResult.match_score >= 80 ? 'text-emerald-500' :
                        tailoredResult.match_score >= 60 ? 'text-amber-500' :
                        'text-rose-500'
                      }`}>
                        {Math.round(tailoredResult.match_score)}%
                      </div>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
                      tailoredResult.match_score >= 80 ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' :
                      tailoredResult.match_score >= 60 ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' :
                      'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                    }`}>
                      ATS Grade: {tailoredResult.ats_grade || 'B+'}
                    </span>
                  </div>

                  {/* Verdict & Alignment Card */}
                  <div className="card-luxury p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm md:col-span-2 flex flex-col justify-between space-y-4">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                          Executive Match Verdict
                        </span>
                        <span className="text-[10px] font-bold text-slate-400">
                          {tailoredResult.timestamp ? new Date(tailoredResult.timestamp).toLocaleTimeString() : 'Just Now'}
                        </span>
                      </div>
                      <h3 className="text-base font-extrabold text-brand-ink dark:text-white mt-1">
                        {tailoredResult.match_verdict || 'Moderate Match - Key Skills Align'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                        Tailored evaluation for <strong className="text-slate-800 dark:text-slate-200">{tailoredResult.job_title}</strong> against candidate resume profile.
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-center">
                      <div className="p-2 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900">
                        <span className="block text-base font-black text-emerald-700 dark:text-emerald-300">
                          {tailoredResult.matching_keywords?.length || 0}
                        </span>
                        <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                          Matching Skills
                        </span>
                      </div>
                      <div className="p-2 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-100 dark:border-amber-900">
                        <span className="block text-base font-black text-amber-700 dark:text-amber-300">
                          {tailoredResult.missing_keywords?.length || 0}
                        </span>
                        <span className="text-[9px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                          Missing Gaps
                        </span>
                      </div>
                      <div className="p-2 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900">
                        <span className="block text-base font-black text-indigo-700 dark:text-indigo-300">
                          {tailoredResult.bullet_point_rewrites?.length || 0}
                        </span>
                        <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                          Bullet Rewrites
                        </span>
                      </div>
                    </div>
                  </div>

                </div>

                {/* 2. Keyword Alignment & Gap Matrix */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  
                  {/* Matching Keywords */}
                  <div className="card-luxury p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      <h4 className="text-xs font-extrabold text-brand-ink dark:text-white uppercase tracking-wider">
                        Matching Target Keywords ({tailoredResult.matching_keywords?.length || 0})
                      </h4>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                      These technical skills and credentials directly match the requisition requirements.
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {tailoredResult.matching_keywords && tailoredResult.matching_keywords.length > 0 ? (
                        tailoredResult.matching_keywords.map((kw: string, i: number) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold border border-emerald-200 dark:border-emerald-800"
                          >
                            <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            {kw}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-slate-400 italic">No exact keyword matches found.</span>
                      )}
                    </div>
                  </div>

                  {/* Missing Keywords & ATS Gaps */}
                  <div className="card-luxury p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                    <div className="flex items-center gap-2">
                      <Flame className="w-4 h-4 text-amber-500" />
                      <h4 className="text-xs font-extrabold text-brand-ink dark:text-white uppercase tracking-wider">
                        Missing Keywords & ATS Gaps ({tailoredResult.missing_keywords?.length || 0})
                      </h4>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                      Incorporate these high-priority keywords into your experience bullets to maximize ATS pass-through.
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {tailoredResult.missing_keywords && tailoredResult.missing_keywords.length > 0 ? (
                        tailoredResult.missing_keywords.map((kw: string, i: number) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-extrabold border border-amber-200 dark:border-amber-800"
                          >
                            <span className="text-amber-500 font-black">+</span>
                            {kw}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-emerald-600 font-bold">100% of major target keywords covered!</span>
                      )}
                    </div>
                  </div>

                </div>

                {/* 3. Tailored Professional Summary */}
                {tailoredResult.tailored_summary && (
                  <div className="card-luxury p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Brain className="w-4 h-4 text-violet-500" />
                        <h4 className="text-xs font-extrabold text-brand-ink dark:text-white uppercase tracking-wider">
                          Tailored Professional Summary (Requisition Optimized)
                        </h4>
                      </div>
                      <button
                        onClick={() => handleCopy(tailoredResult.tailored_summary, 'summary')}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-brand-ink dark:text-slate-200 font-extrabold text-[11px] transition-colors flex items-center gap-1.5"
                      >
                        {copiedKey === 'summary' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            <span className="text-emerald-600 dark:text-emerald-400">Copied!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-slate-500" />
                            <span>Copy Summary</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 leading-relaxed p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
                      {tailoredResult.tailored_summary}
                    </p>
                  </div>
                )}

                {/* 4. Experience Bullet Point Rewriter (STAR Methodology) */}
                {tailoredResult.bullet_point_rewrites && tailoredResult.bullet_point_rewrites.length > 0 && (
                  <div className="card-luxury p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Wand2 className="w-4 h-4 text-indigo-500" />
                        <h4 className="text-xs font-extrabold text-brand-ink dark:text-white uppercase tracking-wider">
                          High-Impact Bullet Point Rewrites (STAR Method)
                        </h4>
                      </div>
                      <span className="text-[11px] font-bold text-slate-400">
                        {tailoredResult.bullet_point_rewrites.length} optimizations
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                      Replace passive descriptions with quantified achievements aligned with target keywords.
                    </p>

                    <div className="space-y-4 pt-2">
                      {tailoredResult.bullet_point_rewrites.map((item: any, idx: number) => {
                        const copyKey = `bullet_${idx}`;
                        return (
                          <div
                            key={idx}
                            className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-3"
                          >
                            {/* Original */}
                            <div className="space-y-1">
                              <span className="text-[10px] font-extrabold text-rose-500 uppercase tracking-wider">
                                Before / Standard Resume Bullet
                              </span>
                              <p className="text-xs text-slate-600 dark:text-slate-400 italic">
                                "{item.original}"
                              </p>
                            </div>

                            {/* Arrow divider */}
                            <div className="flex items-center gap-2 text-indigo-500">
                              <ArrowRight className="w-3.5 h-3.5" />
                              <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                                AI Tailored High-Impact Version
                              </span>
                            </div>

                            {/* Optimized */}
                            <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-indigo-100 dark:border-indigo-900/60 space-y-2">
                              <div className="flex items-start justify-between gap-3">
                                <p className="text-xs font-bold text-slate-900 dark:text-white leading-relaxed">
                                  {item.optimized}
                                </p>
                                <button
                                  onClick={() => handleCopy(item.optimized, copyKey)}
                                  className="shrink-0 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition-colors"
                                  title="Copy rewritten bullet"
                                >
                                  {copiedKey === copyKey ? (
                                    <Check className="w-4 h-4 text-emerald-500" />
                                  ) : (
                                    <Copy className="w-4 h-4" />
                                  )}
                                </button>
                              </div>

                              {item.impact_reason && (
                                <p className="text-[10px] font-medium text-indigo-600 dark:text-indigo-300 pt-1 border-t border-slate-100 dark:border-slate-800">
                                  💡 <strong>Why this wins:</strong> {item.impact_reason}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 5. Actionable Tailoring Tips & Suggestions */}
                {tailoredResult.tailoring_suggestions && tailoredResult.tailoring_suggestions.length > 0 && (
                  <div className="card-luxury p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                    <div className="flex items-center gap-2">
                      <Target className="w-4 h-4 text-amber-500" />
                      <h4 className="text-xs font-extrabold text-brand-ink dark:text-white uppercase tracking-wider">
                        Tailoring Tips & Requisition Alignment Suggestions
                      </h4>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                      {tailoredResult.tailoring_suggestions.map((tip: string, idx: number) => (
                        <div
                          key={idx}
                          className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80"
                        >
                          <CheckCircle2 className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 leading-relaxed">
                            {tip}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 6. Interview Talking Points */}
                {tailoredResult.interview_talking_points && tailoredResult.interview_talking_points.length > 0 && (
                  <div className="card-luxury p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-cyan-500" />
                      <h4 className="text-xs font-extrabold text-brand-ink dark:text-white uppercase tracking-wider">
                        Requisition Interview Talking Points
                      </h4>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                      Bring up these key points when interviewing for this role to prove you meet the core technical challenges.
                    </p>
                    <div className="space-y-2 pt-1">
                      {tailoredResult.interview_talking_points.map((pt: string, idx: number) => (
                        <div
                          key={idx}
                          className="p-3 rounded-2xl bg-cyan-50/50 dark:bg-cyan-950/30 border border-cyan-100 dark:border-cyan-900 text-xs font-medium text-slate-800 dark:text-slate-200 leading-relaxed"
                        >
                          💬 {pt}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              </div>
            )}

          </div>
        )}

        {/* ─────────────────────────────────────────────────────────────
            TAB 2: AI MATCH FEED & 1-CLICK APPLY (PHASE 1)
            ───────────────────────────────────────────────────────────── */}
        {activeTab === 'match-feed' && (
          <div className="space-y-8 animate-fade-in">
            
            {/* Header Hero Banner */}
            <div className="p-6 lg:p-8 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shadow-luxury border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5" />
                    Phase 1: 1-Click Auto-Match
                  </span>
                  <span className="text-xs text-slate-400 font-bold">
                    Realtime ATS Matrix
                  </span>
                </div>
                <h2 className="text-xl lg:text-2xl font-extrabold tracking-tight text-white">
                  Platform AI Match Feed & 1-Click Tailor Apply
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Your active profile resume is dynamically cross-referenced against all platform requisitions.
                  For any compatible position, click <strong className="text-amber-300">Auto-Tailor & Apply</strong> to generate a customized ATS resume and submit with high qualification in 1 click.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row md:flex-col items-start md:items-end gap-3 shrink-0">
                <button
                  onClick={fetchMatchFeed}
                  disabled={loadingMatchFeed}
                  className="px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-white font-extrabold text-xs transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <RotateCw className={`w-3.5 h-3.5 ${loadingMatchFeed ? 'animate-spin' : ''}`} />
                  <span>Refresh Matches</span>
                </button>
                {matchFeedMeta && (
                  <span className="text-[11px] text-indigo-200 font-medium">
                    {matchFeed.length} platform jobs · {matchFeedMeta.candidate_skills_count || 0} skills indexed
                  </span>
                )}
              </div>
            </div>

            {/* Application Success Banner */}
            {applySuccessData && (
              <div className="p-5 rounded-3xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm animate-fade-in">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-100 dark:bg-emerald-900/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="text-sm font-black text-emerald-900 dark:text-emerald-200">
                      1-Click Application Submitted! (ATS Score: {applySuccessData.tailored_score}%)
                    </h4>
                    <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-0.5">
                      Applied to <strong>{applySuccessData.job_title}</strong> at <strong>{applySuccessData.company_name}</strong>. Application status: <span className="font-extrabold">{applySuccessData.status}</span>.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {applySuccessData.tailored_pdf_url && (
                    <a
                      href={applySuccessData.tailored_pdf_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold hover:bg-emerald-50 transition-colors flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      View Tailored PDF
                    </a>
                  )}
                  <button
                    onClick={() => navigate('/applications')}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm transition-colors"
                  >
                    My Applications
                  </button>
                </div>
              </div>
            )}

            {/* No Active Resume Warning */}
            {matchFeedMeta && !matchFeedMeta.has_resume && (
              <div className="p-8 rounded-3xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-center space-y-3">
                <AlertCircle className="w-8 h-8 text-amber-500 mx-auto" />
                <h3 className="text-base font-extrabold text-amber-900 dark:text-amber-200">
                  No Active Resume Found for Cross-Matching
                </h3>
                <p className="text-xs text-amber-700 dark:text-amber-300 max-w-md mx-auto">
                  Upload your candidate resume in the ATS Scanner tab so the engine can extract your skills and score match compatibility.
                </p>
                <button
                  onClick={() => setActiveTab('scanner')}
                  className="px-6 py-2.5 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs shadow-md transition-all cursor-pointer"
                >
                  Upload Resume in Scanner
                </button>
              </div>
            )}

            {/* Loading State */}
            {loadingMatchFeed && (
              <div className="p-16 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-4 shadow-sm">
                <RotateCw className="w-10 h-10 text-indigo-600 animate-spin mx-auto" />
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Cross-referencing Requisitions with AI ATS Engine...
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  Calculating keyword overlap, experience alignment, and tailored compatibility scores.
                </p>
              </div>
            )}

            {/* Match Feed Cards Grid */}
            {!loadingMatchFeed && matchFeed.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {matchFeed.map((item) => {
                  const isHigh = item.match_score >= 70;
                  const isMedium = item.match_score >= 45 && item.match_score < 70;
                  const isApplying = tailorApplyingJobId === item.job_id;

                  return (
                    <div
                      key={item.job_id}
                      className="card-luxury p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm hover:border-indigo-400 dark:hover:border-indigo-600 transition-all flex flex-col justify-between space-y-5"
                    >
                      {/* Top Row: Title, Company, Score Badge */}
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-extrabold text-brand-ink dark:text-white truncate">
                              {item.title}
                            </h3>
                          </div>
                          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5 text-slate-400" />
                            {item.company_name || 'Enterprise Client'}
                          </p>
                        </div>

                        {/* Match Score Badge */}
                        <div className="flex flex-col items-end shrink-0">
                          <div className={`px-3 py-1.5 rounded-2xl font-black text-sm flex items-center gap-1 ${
                            isHigh
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : isMedium
                              ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                          }`}>
                            <Sparkles className="w-3.5 h-3.5" />
                            {item.match_score}%
                          </div>
                          <span className="text-[10px] font-bold text-slate-400 mt-0.5">
                            {item.tier_badge || item.match_tier}
                          </span>
                        </div>
                      </div>

                      {/* Meta Tags: Location, Salary, Mode */}
                      <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        <span className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          {item.location || 'Remote'}
                        </span>
                        <span className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60">
                          <DollarSign className="w-3 h-3 text-slate-400" />
                          {item.salary_range || '$120k - $160k'}
                        </span>
                        <span className="px-2.5 py-1 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60">
                          {item.work_mode || 'Full Time'}
                        </span>
                      </div>

                      {/* Skills Alignment Matrix */}
                      <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        {item.matching_skills && item.matching_skills.length > 0 && (
                          <div className="space-y-1">
                            <span className="text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">
                              Matching Skills ({item.matching_skills.length})
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {item.matching_skills.slice(0, 5).map((sk: string, i: number) => (
                                <span
                                  key={i}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-extrabold border border-emerald-200 dark:border-emerald-800"
                                >
                                  <Check className="w-2.5 h-2.5 text-emerald-600" />
                                  {sk}
                                </span>
                              ))}
                              {item.matching_skills.length > 5 && (
                                <span className="text-[10px] text-slate-400 font-bold self-center">
                                  +{item.matching_skills.length - 5} more
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        {item.missing_skills && item.missing_skills.length > 0 && (
                          <div className="space-y-1 pt-1">
                            <span className="text-[10px] font-extrabold text-amber-600 dark:text-amber-400 uppercase tracking-wider block">
                              Identified Gaps ({item.missing_skills.length})
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {item.missing_skills.slice(0, 4).map((sk: string, i: number) => (
                                <span
                                  key={i}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold border border-amber-200 dark:border-amber-800"
                                >
                                  <span className="text-amber-500 font-bold">+</span>
                                  {sk}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Action Bar */}
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                        <button
                          onClick={() => {
                            setSelectedJobId(item.job_id);
                            setIsCustomJob(false);
                            setActiveTab('tailor');
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          Inspect & Tailor
                        </button>

                        {item.has_applied ? (
                          <span className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-extrabold text-xs border border-emerald-200 dark:border-emerald-800 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            Applied · {item.application_status || 'Under Review'}
                          </span>
                        ) : (
                          <button
                            onClick={() => handle1ClickTailorAndApply(item.job_id)}
                            disabled={isApplying}
                            className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider shadow-sm transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                              item.can_one_click_apply
                                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-emerald-500/20'
                                : 'bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:hover:bg-slate-100 dark:text-slate-900'
                            }`}
                          >
                            {isApplying ? (
                              <>
                                <RotateCw className="w-3.5 h-3.5 animate-spin" />
                                <span>Tailoring & Applying...</span>
                              </>
                            ) : (
                              <>
                                <Zap className="w-3.5 h-3.5 text-amber-300" />
                                <span>Auto-Tailor & Apply</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>

                    </div>
                  );
                })}
              </div>
            )}

            {!loadingMatchFeed && matchFeed.length === 0 && matchFeedMeta?.has_resume && (
              <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-3">
                <Briefcase className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                <h4 className="text-sm font-extrabold text-slate-800 dark:text-white">
                  No Platform Jobs Currently Published
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  Explore thousands of live external tech roles in the External Opportunities tab!
                </p>
                <button
                  onClick={() => setActiveTab('external')}
                  className="px-5 py-2 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs"
                >
                  Browse External Opportunities
                </button>
              </div>
            )}

          </div>
        )}

        {/* ─────────────────────────────────────────────────────────────
            TAB 3: EXTERNAL LIVE OPPORTUNITIES FEED (PHASE 2)
            ───────────────────────────────────────────────────────────── */}
        {activeTab === 'external' && (
          <div className="space-y-8 animate-fade-in">
            
            {/* Header Hero Banner */}
            <div className="p-6 lg:p-8 rounded-3xl bg-gradient-to-r from-emerald-950 via-slate-900 to-indigo-950 text-white shadow-luxury border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5" />
                    Phase 2: Live External Index
                  </span>
                  <span className="text-xs text-slate-400 font-bold">
                    JSearch & Enterprise Live Feed
                  </span>
                </div>
                <h2 className="text-xl lg:text-2xl font-extrabold tracking-tight text-white">
                  External Opportunities with Instant ATS Match
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Indexes live engineering opportunities from OpenAI, Google, Stripe, Meta, Anthropic, Databricks, and global tech portals.
                  Each opening displays your instant personalized ATS compatibility score with 1-click tailoring into downloadable PDFs.
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="px-3.5 py-1.5 rounded-2xl bg-white/10 border border-white/15 text-white font-extrabold text-xs">
                  {externalJobs.length} Live Roles Indexed
                </span>
              </div>
            </div>

            {/* Filter Search Bar */}
            <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-center gap-3">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter by role, skills or company (e.g., Machine Learning, React, Stripe)..."
                  value={externalQuery}
                  onChange={(e) => setExternalQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && fetchExternalJobs()}
                  className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex items-center gap-2 w-full md:w-auto">
                <select
                  value={externalLocation}
                  onChange={(e) => {
                    setExternalLocation(e.target.value);
                    fetchExternalJobs(externalQuery, e.target.value, externalRemoteOnly);
                  }}
                  className="px-3 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none"
                >
                  <option value="All">All Locations</option>
                  <option value="Remote">Remote</option>
                  <option value="San Francisco">San Francisco, CA</option>
                  <option value="New York">New York, NY</option>
                  <option value="Austin">Austin, TX</option>
                  <option value="Seattle">Seattle, WA</option>
                </select>

                <label className="flex items-center gap-2 px-3 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={externalRemoteOnly}
                    onChange={(e) => {
                      setExternalRemoteOnly(e.target.checked);
                      fetchExternalJobs(externalQuery, externalLocation, e.target.checked);
                    }}
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  <span>Remote Only</span>
                </label>

                <button
                  onClick={() => fetchExternalJobs()}
                  disabled={loadingExternalJobs}
                  className="px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-md transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Search</span>
                </button>
              </div>
            </div>

            {/* Loading Indicator */}
            {loadingExternalJobs && (
              <div className="p-16 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-4 shadow-sm">
                <RotateCw className="w-10 h-10 text-emerald-600 animate-spin mx-auto" />
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Querying Live Enterprise Opportunities Feed...
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  Aggregating listings and evaluating instant ATS score match.
                </p>
              </div>
            )}

            {/* External Jobs Grid */}
            {!loadingExternalJobs && externalJobs.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {externalJobs.map((job) => {
                  const isHigh = job.match_score >= 70;
                  const isMedium = job.match_score >= 45 && job.match_score < 70;

                  return (
                    <div
                      key={job.id}
                      className="card-luxury p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm hover:border-emerald-500 dark:hover:border-emerald-500 transition-all flex flex-col justify-between space-y-4"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-start gap-3 min-w-0">
                          {job.company_logo ? (
                            <img
                              src={job.company_logo}
                              alt={job.company}
                              className="w-11 h-11 rounded-2xl object-contain bg-slate-50 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700 shrink-0"
                              onError={(e) => {
                                (e.target as any).style.display = 'none';
                              }}
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-black flex items-center justify-center text-sm shrink-0 border border-emerald-200 dark:border-emerald-800">
                              {job.company.charAt(0)}
                            </div>
                          )}
                          <div className="space-y-0.5 min-w-0">
                            <h3 className="text-sm font-extrabold text-brand-ink dark:text-white truncate">
                              {job.title}
                            </h3>
                            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                              {job.company} · <span className="text-emerald-600 dark:text-emerald-400 font-bold">{job.source || 'Direct Career Site'}</span>
                            </p>
                          </div>
                        </div>

                        {/* Match score badge */}
                        <div className="flex flex-col items-end shrink-0">
                          <span className={`px-2.5 py-1 rounded-xl text-xs font-black flex items-center gap-1 ${
                            isHigh
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : isMedium
                              ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                          }`}>
                            <Sparkles className="w-3 h-3" />
                            {job.match_score}% Match
                          </span>
                          <span className="text-[10px] text-slate-400 font-bold mt-0.5">
                            {job.match_tier || 'Compatibility'}
                          </span>
                        </div>
                      </div>

                      {/* Meta Tags */}
                      <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          {job.location}
                        </span>
                        <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60">
                          <DollarSign className="w-3 h-3 text-slate-400" />
                          {job.salary_range}
                        </span>
                        {job.remote && (
                          <span className="px-2.5 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-bold">
                            Remote
                          </span>
                        )}
                        <span className="text-[10px] text-slate-400 self-center ml-auto">
                          {job.posted_at}
                        </span>
                      </div>

                      {/* Description snippet */}
                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {job.description}
                      </p>

                      {/* Skills Tags */}
                      {job.required_skills && job.required_skills.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {job.required_skills.slice(0, 6).map((sk: string, i: number) => {
                            const isMatched = (job.matching_skills || []).includes(sk);
                            return (
                              <span
                                key={i}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  isMatched
                                    ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                {isMatched ? '✓ ' : ''}{sk}
                              </span>
                            );
                          })}
                        </div>
                      )}

                      {/* Action buttons */}
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                        <button
                          onClick={() => handleSelectExternalJobForTailor(job)}
                          className="px-3.5 py-1.5 rounded-xl bg-violet-50 dark:bg-violet-950/50 hover:bg-violet-100 text-violet-700 dark:text-violet-300 text-xs font-extrabold transition-colors flex items-center gap-1.5 border border-violet-200 dark:border-violet-800"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Tailor Resume for Role</span>
                        </button>

                        <a
                          href={job.apply_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black transition-colors flex items-center gap-1.5 shadow-sm"
                        >
                          <span>Apply on {job.source?.split(' ')[0] || 'Source'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>

                    </div>
                  );
                })}
              </div>
            )}

          </div>
        )}

        {/* ─────────────────────────────────────────────────────────────
            TAB 4: RESUME SCANNER & UPLOAD (PRESERVED FULL FUNCTIONALITY)
            ───────────────────────────────────────────────────────────── */}
        {activeTab === 'scanner' && (
          <div className="space-y-8">
            {/* Upload Zone */}
            {!parsed && (
              <div
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                className={`relative card-luxury p-10 flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
                  dragActive ? 'border-indigo-400 bg-indigo-50/50 scale-[1.01]' : 'border-stoneBorder hover:border-indigo-200'
                }`}
                onClick={() => !file && fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  className="hidden"
                  onChange={handleFileSelect}
                />

                {!file ? (
                  <>
                    <div className="w-16 h-16 rounded-3xl bg-indigo-100 flex items-center justify-center mb-4">
                      <Upload className="w-8 h-8 text-indigo-500" />
                    </div>
                    <h3 className="text-sm font-extrabold text-brand-ink mb-1">Drop your resume here or click to browse</h3>
                    <p className="text-xs text-slate-400 font-medium">Supports PDF and DOCX • Max 10MB</p>
                  </>
                ) : (
                  <div className="w-full max-w-md space-y-4">
                    <div className="flex items-center gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <div className="w-12 h-12 rounded-2xl bg-indigo-100 flex items-center justify-center shrink-0">
                        <FileType className="w-6 h-6 text-indigo-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-extrabold text-brand-ink truncate">{file.name}</p>
                        <p className="text-[10px] text-slate-400 font-medium">{(file.size / 1024).toFixed(1)} KB</p>
                      </div>
                      <button onClick={(e) => { e.stopPropagation(); handleRemove(); }} className="p-2 rounded-lg hover:bg-slate-200 transition-colors">
                        <X className="w-4 h-4 text-slate-400" />
                      </button>
                    </div>

                    {uploading && (
                      <div className="space-y-2">
                        <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                          <div className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
                        </div>
                        <p className="text-[10px] font-bold text-indigo-600 text-center">
                          {uploadProgress < 100 ? `Uploading... ${uploadProgress}%` : 'AI is analyzing your resume...'}
                        </p>
                      </div>
                    )}

                    {!uploading && (
                      <div className="flex items-center gap-3 justify-center" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={handleUpload}
                          className="px-6 py-3 rounded-2xl bg-brand-primary hover:bg-sb-700 text-white font-extrabold text-sm shadow-luxury transition-all flex items-center gap-2"
                        >
                          <Brain className="w-4 h-4" /> Analyze Resume
                        </button>
                        <button
                          onClick={handleReplace}
                          className="px-4 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-brand-ink font-extrabold text-sm transition-all flex items-center gap-2"
                        >
                          <RotateCw className="w-4 h-4" /> Replace
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {error && (
              <div className="flex items-center gap-3 px-5 py-4 rounded-2xl bg-rose-50 border border-rose-200">
                <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />
                <p className="text-xs font-bold text-rose-700">{error}</p>
              </div>
            )}

            {/* Parsed Results */}
            {parsed && (
              <div className="space-y-6">
                {/* Action Bar */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    <h3 className="text-sm font-extrabold text-emerald-700">Resume analyzed successfully</h3>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => {
                        setActiveTab('tailor');
                      }}
                      className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-extrabold text-[11px] transition-colors flex items-center gap-1.5 shadow-sm"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Tailor Against Jobs
                    </button>
                    <button onClick={handleReplace} className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-brand-ink font-extrabold text-[11px] transition-colors flex items-center gap-1.5">
                      <RotateCw className="w-3.5 h-3.5" /> Upload New
                    </button>
                    <button onClick={handleRemove} className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 font-extrabold text-[11px] transition-colors flex items-center gap-1.5">
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                </div>

                {/* ATS Score Card */}
                {parsed.ats_score != null && (
                  <div className={`card-luxury p-8 text-center space-y-3 ${
                    parsed.ats_score >= 80 ? 'bg-gradient-to-br from-emerald-900 to-slate-900' : 
                    parsed.ats_score >= 60 ? 'bg-gradient-to-br from-amber-900 to-slate-900' : 
                    'bg-gradient-to-br from-rose-900 to-slate-900'
                  } text-white`}>
                    <Target className="w-8 h-8 mx-auto opacity-60" />
                    <p className="text-5xl font-black">{parsed.ats_score}%</p>
                    <p className="text-xs font-bold uppercase tracking-wider opacity-70">ATS Compatibility Score</p>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* 1. Personal Information */}
                  <div className="card-luxury p-6 space-y-3 lg:col-span-2">
                    <h3 className="text-xs font-extrabold text-brand-ink uppercase tracking-wider flex items-center gap-2">
                      <User className="w-4 h-4 text-indigo-500" /> 1. Personal Information
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                      <InfoRow icon={User} label="Full Name" value={parsed.personal_information?.full_name || parsed.candidate_name || parsed.name || "Not Available"} />
                      <InfoRow icon={Mail} label="Email" value={parsed.personal_information?.email || parsed.email || "Not Available"} />
                      <InfoRow icon={Phone} label="Phone" value={parsed.personal_information?.phone || parsed.phone || "Not Available"} />
                      <InfoRow icon={Globe} label="Location" value={parsed.personal_information?.location || parsed.location || "Not Available"} />
                      <InfoRow icon={Github} label="GitHub" value={parsed.personal_information?.github || parsed.github || "Not Available"} isLink={parsed.personal_information?.github !== "Not Available" && parsed.github !== "Not Available"} />
                      <InfoRow icon={Linkedin} label="LinkedIn" value={parsed.personal_information?.linkedin || parsed.linkedin || "Not Available"} isLink={parsed.personal_information?.linkedin !== "Not Available" && parsed.linkedin !== "Not Available"} />
                      <InfoRow icon={Globe} label="Portfolio" value={parsed.personal_information?.portfolio || parsed.portfolio || "Not Available"} isLink={parsed.personal_information?.portfolio !== "Not Available" && parsed.portfolio !== "Not Available"} />
                    </div>
                  </div>

                  {/* 2. Professional Summary */}
                  <div className="card-luxury p-6 space-y-3 lg:col-span-2">
                    <h3 className="text-xs font-extrabold text-brand-ink uppercase tracking-wider flex items-center gap-2">
                      <FileText className="w-4 h-4 text-indigo-500" /> 2. Professional Summary
                    </h3>
                    <p className="text-sm font-medium text-slate-600 leading-relaxed">
                      {parsed.professional_summary?.summary || parsed.summary || "Not Available"}
                    </p>
                    <div className="flex items-center gap-4 text-xs font-semibold text-slate-500 pt-2">
                      <span>Experience Level: <strong className="text-brand-ink">{parsed.professional_summary?.experience_years || parsed.experience_years || "Not Available"}</strong></span>
                    </div>
                  </div>

                  {/* 3. Education */}
                  <div className="card-luxury p-6 space-y-3">
                    <h3 className="text-xs font-extrabold text-brand-ink uppercase tracking-wider flex items-center gap-2">
                      <GraduationCap className="w-4 h-4 text-amber-500" /> 3. Education
                    </h3>
                    {parsed.education && parsed.education.length > 0 ? (
                      <div className="space-y-3">
                        {parsed.education.map((edu: any, i: number) => (
                          <div key={i} className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
                            <p className="text-xs font-extrabold text-brand-ink">{edu.degree || edu.branch || "Degree Not Available"}</p>
                            <p className="text-[11px] text-slate-500 font-medium">{edu.college || edu.university || "Institution Not Available"}</p>
                            <div className="flex items-center gap-3 text-[10px] text-slate-400 font-bold">
                              {edu.year && <span>Year: {edu.year}</span>}
                              {edu.cgpa && <span>CGPA: {edu.cgpa}</span>}
                              {edu.percentage && <span>Marks: {edu.percentage}</span>}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">Not Available</p>
                    )}
                  </div>

                  {/* 4. Experience */}
                  <div className="card-luxury p-6 space-y-3">
                    <h3 className="text-xs font-extrabold text-brand-ink uppercase tracking-wider flex items-center gap-2">
                      <Briefcase className="w-4 h-4 text-indigo-500" /> 4. Work Experience
                    </h3>
                    {parsed.work_experience && parsed.work_experience.length > 0 ? (
                      <div className="space-y-3">
                        {parsed.work_experience.map((exp: any, i: number) => (
                          <div key={i} className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
                            <p className="text-xs font-extrabold text-brand-ink">{exp.job_title || "Job Title Not Available"} @ {exp.company_name || "Company Not Available"}</p>
                            <p className="text-[10px] text-slate-400 font-bold">{exp.joining_date || "N/A"} - {exp.ending_date || "Present"} ({exp.duration || "Duration N/A"})</p>
                            {exp.responsibilities && exp.responsibilities.length > 0 && (
                              <ul className="list-disc list-inside text-[11px] text-slate-600 space-y-0.5 mt-1">
                                {exp.responsibilities.map((r: string, idx: number) => <li key={idx}>{r}</li>)}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">Not Available</p>
                    )}
                  </div>

                  {/* 5. Internships */}
                  <div className="card-luxury p-6 space-y-3">
                    <h3 className="text-xs font-extrabold text-brand-ink uppercase tracking-wider flex items-center gap-2">
                      <Briefcase className="w-4 h-4 text-emerald-500" /> 5. Internships
                    </h3>
                    {parsed.internships && parsed.internships.length > 0 ? (
                      <div className="space-y-3">
                        {parsed.internships.map((intern: any, i: number) => (
                          <div key={i} className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
                            <p className="text-xs font-extrabold text-brand-ink">{intern.role || "Intern"} @ {intern.company || "Company Not Available"}</p>
                            <p className="text-[10px] text-slate-400 font-bold">{intern.duration || "Duration Not Available"}</p>
                            {intern.description && <p className="text-[11px] text-slate-600 font-medium">{intern.description}</p>}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">Not Available</p>
                    )}
                  </div>

                  {/* 6. Projects */}
                  <div className="card-luxury p-6 space-y-3">
                    <h3 className="text-xs font-extrabold text-brand-ink uppercase tracking-wider flex items-center gap-2">
                      <Code className="w-4 h-4 text-cyan-500" /> 6. Projects
                    </h3>
                    {parsed.projects && parsed.projects.length > 0 ? (
                      <div className="space-y-3">
                        {parsed.projects.map((proj: any, i: number) => {
                          const projName = typeof proj === 'string' ? proj : proj.project_name || proj.name || "Untitled Project";
                          const projDesc = typeof proj === 'string' ? '' : proj.description;
                          return (
                            <div key={i} className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
                              <p className="text-xs font-extrabold text-brand-ink">{projName}</p>
                              {projDesc && <p className="text-[11px] text-slate-600 font-medium">{projDesc}</p>}
                              {proj.github_link && proj.github_link !== 'Not Available' && (
                                <a href={proj.github_link} target="_blank" rel="noreferrer" className="text-[10px] font-bold text-indigo-600 hover:underline flex items-center gap-1">
                                  GitHub Repo <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">Not Available</p>
                    )}
                  </div>

                  {/* 7. Skills */}
                  <div className="card-luxury p-6 space-y-3">
                    <h3 className="text-xs font-extrabold text-brand-ink uppercase tracking-wider flex items-center gap-2">
                      <Code className="w-4 h-4 text-emerald-500" /> 7. Skills ({parsed.skills?.length || 0})
                    </h3>
                    {parsed.skills && parsed.skills.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {parsed.skills.map((sk: any, i: number) => {
                          const name = typeof sk === 'string' ? sk : sk.skill_name;
                          if (!name || name === 'Not Available') return null;
                          return (
                            <span key={i} className="px-3 py-1.5 rounded-full bg-slate-100 text-[11px] font-bold text-slate-700">
                              {name}
                            </span>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">Not Available</p>
                    )}
                  </div>

                  {/* 8. Certifications */}
                  <div className="card-luxury p-6 space-y-3">
                    <h3 className="text-xs font-extrabold text-brand-ink uppercase tracking-wider flex items-center gap-2">
                      <Award className="w-4 h-4 text-violet-500" /> 8. Certifications
                    </h3>
                    {parsed.certifications && parsed.certifications.length > 0 ? (
                      <div className="space-y-2">
                        {parsed.certifications.map((cert: any, i: number) => {
                          const certName = typeof cert === 'string' ? cert : cert.certificate_name;
                          return (
                            <div key={i} className="flex items-center gap-2 text-xs font-medium text-slate-600">
                              <CheckCircle2 className="w-3.5 h-3.5 text-violet-500 shrink-0" /> {certName}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">Not Available</p>
                    )}
                  </div>

                  {/* 9. Achievements */}
                  <div className="card-luxury p-6 space-y-3">
                    <h3 className="text-xs font-extrabold text-brand-ink uppercase tracking-wider flex items-center gap-2">
                      <Star className="w-4 h-4 text-amber-500" /> 9. Achievements
                    </h3>
                    {parsed.achievements && parsed.achievements.length > 0 ? (
                      <div className="space-y-2">
                        {parsed.achievements.map((ach: any, i: number) => {
                          const title = typeof ach === 'string' ? ach : ach.title || ach.description;
                          return (
                            <div key={i} className="p-2.5 bg-slate-50 rounded-xl border border-slate-100 text-xs font-medium text-slate-700">
                              {title}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">Not Available</p>
                    )}
                  </div>

                  {/* 10. Languages */}
                  <div className="card-luxury p-6 space-y-3">
                    <h3 className="text-xs font-extrabold text-brand-ink uppercase tracking-wider flex items-center gap-2">
                      <Globe className="w-4 h-4 text-blue-500" /> 10. Languages
                    </h3>
                    {parsed.languages && parsed.languages.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {parsed.languages.map((lang: any, i: number) => {
                          const name = typeof lang === 'string' ? lang : lang.language_name;
                          return (
                            <span key={i} className="px-3 py-1 bg-blue-50 text-blue-700 rounded-lg text-xs font-bold border border-blue-100">
                              {name}
                            </span>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">Not Available</p>
                    )}
                  </div>

                  {/* ATS Analytics & Suggestions */}
                  {parsed.ats_analysis && (
                    <div className="card-luxury p-6 space-y-3 lg:col-span-2 border-l-4 border-indigo-500">
                      <h3 className="text-xs font-extrabold text-brand-ink uppercase tracking-wider flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-indigo-500" /> ATS Compatibility Insights & Keyword Breakdown
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                        <div>
                          <p className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider mb-2">Technical Keywords Found</p>
                          <div className="flex flex-wrap gap-1.5">
                            {(parsed.ats_analysis.technical_keywords || []).map((kw: string, i: number) => (
                              <span key={i} className="px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-md text-[10px] font-bold">
                                {kw}
                              </span>
                            ))}
                          </div>
                        </div>
                        <div>
                          <p className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider mb-2">Strengths</p>
                          <ul className="list-disc list-inside text-xs text-slate-600 font-medium space-y-1">
                            {(parsed.ats_analysis.strengths || ["Clean structure", "Relevant domain terminology"]).map((st: string, i: number) => (
                              <li key={i}>{st}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

              </div>
            )}
          </div>
        )}

      </main>
    </>
  );
};
