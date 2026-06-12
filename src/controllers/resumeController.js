const Resume = require('../models/Resume');
const { sendResponse, sendError } = require('../utils/apiResponse');
const { uploadBuffer, deleteFile } = require('../services/cloudinaryService');
const { analyzeResume } = require('../services/geminiService');
const { extractTextFromResume, getResumeText } = require('../services/resumeParserService');
const asyncHandler = require('../utils/asyncHandler');

const runResumeAnalysis = async (resume, buffer) => {
  const resumeText = await extractTextFromResume(buffer, resume.fileType);
  resume.extractedText = resumeText;
  const analysis = await analyzeResume(resumeText);
  resume.analysis = { ...analysis, analyzedAt: new Date() };
  await resume.save();
  return { analysis: resume.analysis, extractedText: resumeText };
};

const analyzeResumeById = async (resume, optionalText) => {
  const resumeText = optionalText || (await getResumeText(resume));
  const analysis = await analyzeResume(resumeText);
  resume.extractedText = resumeText;
  resume.analysis = { ...analysis, analyzedAt: new Date() };
  await resume.save();
  return resume.analysis;
};

const uploadResume = asyncHandler(async (req, res) => {
  if (!req.file) return sendError(res, 400, 'No file uploaded');

  const ext = req.file.originalname.split('.').pop().toLowerCase();
  if (!['pdf', 'docx'].includes(ext)) {
    return sendError(res, 400, 'Only PDF and DOCX files are allowed');
  }

  await Resume.updateMany({ user: req.user._id }, { isActive: false });

  const result = await uploadBuffer(req.file.buffer, 'resumes', 'raw');

  const resume = await Resume.create({
    user: req.user._id,
    fileName: req.file.originalname,
    fileUrl: result.secure_url,
    publicId: result.public_id,
    fileType: ext,
    fileSize: req.file.size,
    isActive: true,
  });

  let analysis = null;
  let analysisError = null;

  try {
    const result_analysis = await runResumeAnalysis(resume, req.file.buffer);
    analysis = result_analysis.analysis;
  } catch (err) {
    analysisError = err.message || 'Analysis failed';
  }

  sendResponse(res, 201, true, analysis ? 'Resume uploaded and analyzed' : 'Resume uploaded (analysis pending)', {
    resume,
    analysis,
    analysisError,
  });
});

const getResumes = asyncHandler(async (req, res) => {
  const resumes = await Resume.find({ user: req.user._id }).sort({ createdAt: -1 });
  sendResponse(res, 200, true, 'Resumes fetched', { resumes });
});

const getActiveResume = asyncHandler(async (req, res) => {
  const resume = await Resume.findOne({ user: req.user._id, isActive: true });
  sendResponse(res, 200, true, 'Active resume fetched', { resume });
});

const analyzeResumeHandler = asyncHandler(async (req, res) => {
  const resume = await Resume.findOne({ _id: req.params.id, user: req.user._id });
  if (!resume) return sendError(res, 404, 'Resume not found');

  try {
    const analysis = await analyzeResumeById(resume, req.body.resumeText || null);
    sendResponse(res, 200, true, 'Resume analyzed', { analysis });
  } catch (error) {
    const status = error.isQuotaError ? 429 : error.isBusyError ? 503 : 500;
    return sendError(res, status, error.message || 'Failed to analyze resume');
  }
});

const reanalyzeResume = asyncHandler(async (req, res) => {
  const resume = await Resume.findOne({ _id: req.params.id, user: req.user._id });
  if (!resume) return sendError(res, 404, 'Resume not found');

  try {
    const analysis = await analyzeResumeById(resume);
    sendResponse(res, 200, true, 'Resume re-analyzed successfully', { analysis, resume });
  } catch (error) {
    const status = error.isQuotaError ? 429 : error.isBusyError ? 503 : 500;
    return sendError(res, status, error.message || 'Failed to re-analyze resume');
  }
});

const deleteResume = asyncHandler(async (req, res) => {
  const resume = await Resume.findOne({ _id: req.params.id, user: req.user._id });
  if (!resume) return sendError(res, 404, 'Resume not found');

  await deleteFile(resume.publicId, 'raw');
  await resume.deleteOne();

  sendResponse(res, 200, true, 'Resume deleted');
});

module.exports = {
  uploadResume,
  getResumes,
  getActiveResume,
  analyzeResumeHandler,
  reanalyzeResume,
  deleteResume,
};
