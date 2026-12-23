import os
import uuid
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, UploadFile, File, Form, Depends, HTTPException, status, Response
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from app.core.db import get_db
from app.dependencies.auth import get_current_user, require_role
from app.models.domain import User, Candidate, Resume, ResumeSkill, JobApplication, JobPosting
from app.services.resume_service import resume_service
from app.services.ai_engine import ai_engine
from app.services.pdf_service import pdf_generator

router = APIRouter(prefix="/resume", tags=["Resume & ATS Pipeline"])

UPLOAD_DIR = os.path.join(os.getcwd(), "static", "uploads", "resumes")
os.makedirs(UPLOAD_DIR, exist_ok=True)

@router.post("/parse")
@router.post("/upload")
async def upload_and_parse_resume(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Production-ready endpoint to upload, validate, extract, parse, version, and store resume in normalized PostgreSQL tables."""
    filename = file.filename or "resume.pdf"
    content = await file.read()

    # 1. Validate File & Extract Clean Text (Supports PDF & DOCX)
    raw_text = resume_service.extract_text_from_file_bytes(content, filename, max_size_mb=10)

    # 2. Get or Create Candidate Profile
    res_c = await db.execute(select(Candidate).where(Candidate.user_id == user.id))
    candidate = res_c.scalars().first()
    if not candidate:
        candidate = Candidate(
            id=f"cand-{uuid.uuid4().hex[:8]}",
            user_id=user.id,
            target_role="Full Stack Engineer",
            experience_level="Mid-Level"
        )
        db.add(candidate)
        await db.flush()

    # 3. Save File to Disk
    safe_filename = f"{candidate.id}_v{uuid.uuid4().hex[:6]}_{filename}"
    disk_path = os.path.join(UPLOAD_DIR, safe_filename)
    try:
        with open(disk_path, "wb") as f:
            f.write(content)
    except Exception:
        pass
    web_url = f"/uploads/resumes/{safe_filename}"
    candidate.resume_url = web_url

    # 4. Parse, Normalize into PostgreSQL, Version & Auto-Sync Candidate Profile
    full_parsed_resume = await resume_service.parse_and_store_resume(
        db=db,
        candidate=candidate,
        file_name=filename,
        file_path=web_url,
        raw_text=raw_text,
        file_content=content
    )

    return full_parsed_resume

@router.get("/my-resume", summary="Get Active Candidate Resume & Profile Data")
async def get_my_resume(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Retrieves active normalized resume and full parsed structure for current candidate."""
    res_c = await db.execute(select(Candidate).where(Candidate.user_id == user.id))
    candidate = res_c.scalars().first()
    if not candidate:
        return None

    res_r = await db.execute(
        select(Resume)
        .where(Resume.candidate_id == candidate.id, Resume.is_active == True)
        .order_by(Resume.created_at.desc())
    )
    resume = res_r.scalars().first()
    
    if not resume:
        # Fallback to most recent resume if no active flag set
        res_r2 = await db.execute(
            select(Resume).where(Resume.candidate_id == candidate.id).order_by(Resume.created_at.desc())
        )
        resume = res_r2.scalars().first()

    if not resume:
        return None

    return await resume_service.get_full_parsed_resume(db, resume.id)

@router.get("/versions", summary="Get Candidate Resume Upload Versions")
async def get_resume_versions(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Retrieves list of all resume upload versions for candidate history."""
    res_c = await db.execute(select(Candidate).where(Candidate.user_id == user.id))
    candidate = res_c.scalars().first()
    if not candidate:
        return []

    return await resume_service.get_resume_versions(db, candidate.id)

@router.get("/recruiter-view/{candidate_id}", summary="Get Full Parsed Resume for Recruiter View")
async def get_recruiter_candidate_view(
    candidate_id: str,
    user: User = Depends(require_role(["recruiter", "admin"])),
    db: AsyncSession = Depends(get_db)
):
    """Returns normalized parsed resume data, experience, education, projects, skills, and ATS breakdown for recruiter view."""
    res_r = await db.execute(
        select(Resume)
        .where(Resume.candidate_id == candidate_id, Resume.is_active == True)
        .order_by(Resume.created_at.desc())
    )
    resume = res_r.scalars().first()

    if not resume:
        res_r2 = await db.execute(
            select(Resume).where(Resume.candidate_id == candidate_id).order_by(Resume.created_at.desc())
        )
        resume = res_r2.scalars().first()

    if not resume:
        raise HTTPException(status_code=404, detail="Candidate resume not found.")

    return await resume_service.get_full_parsed_resume(db, resume.id)

@router.get("/interview-context/{candidate_id}", summary="Get Candidate Resume AI Interview Context")
async def get_interview_resume_context(
    candidate_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Returns formatted context payload (skills, projects, ATS missing skills) for AI Question Generator."""
    res_r = await db.execute(
        select(Resume)
        .where(Resume.candidate_id == candidate_id, Resume.is_active == True)
        .order_by(Resume.created_at.desc())
    )
    resume = res_r.scalars().first()
    if not resume:
        return {"skills": [], "projects": [], "missing_skills": [], "summary": ""}

    full_data = await resume_service.get_full_parsed_resume(db, resume.id)
    skills = [s["skill_name"] for s in full_data.get("skills", [])]
    projects = [p["project_name"] for p in full_data.get("projects", [])]
    missing = full_data.get("ats_analysis", {}).get("missing_keywords", [])

    return {
        "resume_id": resume.id,
        "summary": resume.summary,
        "skills": skills,
        "projects": projects,
        "missing_skills": missing,
        "experience_years": resume.experience_years
    }

@router.delete("/my-resume", summary="Delete Stored Resume")
async def delete_my_resume(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Deletes stored candidate resume records from database."""
    res_c = await db.execute(select(Candidate).where(Candidate.user_id == user.id))
    candidate = res_c.scalars().first()
    if not candidate:
        return {"message": "No candidate profile found."}

    res_apps = await db.execute(select(JobApplication).where(JobApplication.candidate_id == candidate.id))
    apps = res_apps.scalars().all()
    for app in apps:
        app.resume_id = None

    res_r = await db.execute(select(Resume).where(Resume.candidate_id == candidate.id))
    resumes = res_r.scalars().all()
    for r in resumes:
        await db.delete(r)

    candidate.resume_url = None
    candidate.status = "Registered"
    await db.commit()

    return {"message": "Resume and associated versions deleted successfully."}

class ResumeTailorRequest(BaseModel):
    job_id: Optional[str] = None
    job_title: Optional[str] = None
    job_description: Optional[str] = None
    resume_id: Optional[str] = None
    custom_resume_text: Optional[str] = None

@router.post("/tailor-and-optimize", summary="AI Resume Tailor & Optimizer Against Job Requisition")
async def tailor_and_optimize_resume_endpoint(
    body: ResumeTailorRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Compares candidate's resume against a live Job Requisition (or custom JD)
    and returns tailored ATS scoring, missing keywords, bullet point optimizations,
    customized professional summary, and interview talking points.
    """
    # 1. Resolve Resume Text
    resume_text = (body.custom_resume_text or "").strip()
    resume_title = None

    if not resume_text:
        res_c = await db.execute(select(Candidate).where(Candidate.user_id == user.id))
        candidate = res_c.scalars().first()
        if candidate:
            target_rid = body.resume_id
            if target_rid:
                res_r = await db.execute(select(Resume).where(Resume.id == target_rid))
            else:
                res_r = await db.execute(
                    select(Resume)
                    .where(Resume.candidate_id == candidate.id, Resume.is_active == True)
                    .order_by(Resume.created_at.desc())
                )
            resume_obj = res_r.scalars().first()
            if not resume_obj:
                res_r2 = await db.execute(
                    select(Resume)
                    .where(Resume.candidate_id == candidate.id)
                    .order_by(Resume.created_at.desc())
                )
                resume_obj = res_r2.scalars().first()
            
            if resume_obj:
                resume_text = resume_obj.raw_text or resume_obj.summary or ""
                resume_title = resume_obj.file_name

    if not resume_text or len(resume_text.strip()) < 30:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No resume content found. Please upload a resume first or provide resume text to optimize."
        )

    # 2. Resolve Job Requisition
    job_title = body.job_title
    job_desc = (body.job_description or "").strip()

    if body.job_id:
        res_j = await db.execute(select(JobPosting).where(JobPosting.id == body.job_id))
        job = res_j.scalar_one_or_none()
        if job:
            if not job_title:
                job_title = f"{job.title} at {job.company_name or 'Enterprise Client'}"
            if not job_desc:
                req_skills = getattr(job, "required_skills", None) or []
                pref_skills = getattr(job, "preferred_skills", None) or []
                all_skills = req_skills if isinstance(req_skills, list) else [str(req_skills)]
                if isinstance(pref_skills, list):
                    all_skills.extend(pref_skills)
                skills_str = ", ".join(all_skills)
                exp_req = getattr(job, "experience_required", None) or getattr(job, "experience_level", "")
                requirements_str = getattr(job, "requirements", "") or ""
                job_desc = f"{job.title}\nCompany: {job.company_name or 'Enterprise'}\n{job.description or ''}\nRequirements: {requirements_str}\nRequired Skills: {skills_str}\nExperience: {exp_req}\nLocation: {job.location or ''}"

    if not job_desc or len(job_desc.strip()) < 20:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please provide a target job description or select an active job requisition."
        )

    # 3. Run AI Resume Tailor
    result = await ai_engine.tailor_and_optimize_resume(
        resume_text=resume_text,
        job_description=job_desc,
        job_title=job_title
    )

    matching_kw = result.get("matching_keywords") or result.get("matching_skills") or []
    missing_kw = result.get("missing_keywords") or result.get("missing_skills") or []
    suggestions = result.get("tailoring_suggestions") or result.get("tailoring_recommendations") or []
    raw_rewrites = result.get("bullet_point_rewrites") or result.get("optimized_bullet_points") or []

    formatted_rewrites = []
    if isinstance(raw_rewrites, list):
        for r in raw_rewrites:
            if isinstance(r, dict):
                formatted_rewrites.append({
                    "original": r.get("original", ""),
                    "optimized": r.get("optimized", ""),
                    "impact_reason": r.get("impact_reason") or r.get("reason") or "Quantifies impact and aligns with target job requirements."
                })

    result["matching_keywords"] = matching_kw
    result["missing_keywords"] = missing_kw
    result["tailoring_suggestions"] = suggestions
    result["bullet_point_rewrites"] = formatted_rewrites
    result["match_verdict"] = result.get("match_verdict") or result.get("executive_verdict") or "Role Match Evaluated"
    result["job_title"] = job_title or "Target Role"
    result["resume_file_name"] = resume_title or "Active Resume"

    return result


class GenerateTailoredPdfRequest(BaseModel):
    job_title: Optional[str] = "Target Role"
    company_name: Optional[str] = None
    tailored_summary: Optional[str] = None
    matching_keywords: Optional[List[str]] = None
    bullet_point_rewrites: Optional[List[Dict[str, Any]]] = None
    match_score: Optional[float] = 90.0
    parsed_skills: Optional[List[str]] = None
    candidate_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    location: Optional[str] = None
    linkedin_url: Optional[str] = None
    github_url: Optional[str] = None
    portfolio_url: Optional[str] = None
    resume_id: Optional[str] = None


@router.post("/generate-tailored-pdf", summary="Generate & Download 100% ATS-Compliant PDF Resume")
async def generate_tailored_pdf(
    body: GenerateTailoredPdfRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Phase 3: ATS-Optimized PDF Generator.
    Generates a clean, single-column, strictly formatted ATS PDF resume (ReportLab)
    infused with the tailored summary, high-impact STAR bullet rewrites, and prioritized keywords.
    Streams back downloadable PDF binary.
    """
    res_c = await db.execute(select(Candidate).where(Candidate.user_id == user.id))
    candidate = res_c.scalars().first()

    parsed_resume = None
    if candidate:
        # Load active resume or specific resume_id
        if body.resume_id:
            res_r = await db.execute(select(Resume).where(Resume.id == body.resume_id))
            active_resume = res_r.scalar_one_or_none()
        else:
            res_r = await db.execute(
                select(Resume)
                .where(Resume.candidate_id == candidate.id, Resume.is_active == True)
                .order_by(Resume.created_at.desc())
            )
            active_resume = res_r.scalars().first()
            if not active_resume:
                res_r2 = await db.execute(
                    select(Resume).where(Resume.candidate_id == candidate.id).order_by(Resume.created_at.desc())
                )
                active_resume = res_r2.scalars().first()

        if active_resume:
            parsed_resume = await resume_service.get_full_parsed_resume(db, active_resume.id)

    candidate_info = {
        "candidate_name": body.candidate_name or (parsed_resume.get("candidate_name") if parsed_resume else user.full_name) or "Candidate",
        "email": body.email or (parsed_resume.get("email") if parsed_resume else user.email) or "",
        "phone": body.phone or (parsed_resume.get("phone") if parsed_resume else (candidate.phone if candidate else "")) or "",
        "location": body.location or (parsed_resume.get("location") if parsed_resume else (candidate.location if candidate else "")) or "",
        "linkedin": body.linkedin_url or (parsed_resume.get("linkedin") if parsed_resume else (candidate.linkedin_url if candidate else "")) or "",
        "github": body.github_url or (parsed_resume.get("github") if parsed_resume else (candidate.github_url if candidate else "")) or "",
        "portfolio": body.portfolio_url or (parsed_resume.get("portfolio") if parsed_resume else (candidate.portfolio_url if candidate else "")) or "",
    }

    tailored_data = {
        "job_title": body.job_title or "Target Role",
        "tailored_summary": body.tailored_summary or (parsed_resume.get("summary") if parsed_resume else ""),
        "matching_keywords": body.matching_keywords or (parsed_resume.get("skills") if parsed_resume else []),
        "bullet_point_rewrites": body.bullet_point_rewrites or [],
        "match_score": body.match_score or 90.0,
        "company_name": body.company_name or ""
    }

    try:
        pdf_bytes = pdf_generator.generate_tailored_resume_pdf(
            candidate_info=candidate_info,
            tailored_data=tailored_data,
            parsed_resume=parsed_resume
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate ATS PDF resume: {str(e)}"
        )

    safe_role = "".join(c if c.isalnum() else "_" for c in (body.job_title or "Optimized")).strip("_")
    filename = f"SmartHire_ATS_Tailored_{safe_role}.pdf"

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Access-Control-Expose-Headers": "Content-Disposition"
        }
    )

