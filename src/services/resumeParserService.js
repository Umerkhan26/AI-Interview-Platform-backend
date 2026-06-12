const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');

const MIN_TEXT_LENGTH = 50;

const extractTextFromResume = async (buffer, fileType) => {
  let text = '';

  if (fileType === 'pdf') {
    const parsed = await pdfParse(buffer);
    text = parsed.text || '';
  } else if (fileType === 'docx') {
    const result = await mammoth.extractRawText({ buffer });
    text = result.value || '';
  } else {
    throw new Error('Unsupported file type. Only PDF and DOCX are allowed.');
  }

  const cleaned = text.replace(/\s+/g, ' ').trim();

  if (cleaned.length < MIN_TEXT_LENGTH) {
    throw new Error('Could not extract enough text from resume. Ensure the file is not scanned/image-only.');
  }

  return cleaned;
};

const downloadFileBuffer = async (fileUrl) => {
  const response = await fetch(fileUrl);
  if (!response.ok) {
    throw new Error('Failed to download resume file from storage');
  }
  return Buffer.from(await response.arrayBuffer());
};

const getResumeText = async (resume) => {
  if (resume.extractedText?.length >= MIN_TEXT_LENGTH) {
    return resume.extractedText;
  }

  const buffer = await downloadFileBuffer(resume.fileUrl);
  const text = await extractTextFromResume(buffer, resume.fileType);
  resume.extractedText = text;
  await resume.save();
  return text;
};

module.exports = { extractTextFromResume, getResumeText, downloadFileBuffer };
