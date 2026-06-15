const ROLE_CATEGORIES = [
  {
    id: 'web',
    label: 'Web & MERN Stack',
    roles: [
      'React Developer',
      'Node.js Developer',
      'Full Stack Developer',
      'Frontend Developer',
      'Backend Developer',
    ],
  },
  {
    id: 'ai',
    label: 'AI & Machine Learning',
    roles: [
      'AI Engineer',
      'Machine Learning Engineer',
      'Data Scientist',
      'Deep Learning Engineer',
      'NLP Engineer',
      'Computer Vision Engineer',
      'Prompt Engineer',
      'MLOps Engineer',
    ],
  },
  {
    id: 'languages',
    label: 'Software Engineering',
    roles: [
      'Python Developer',
      'Java Developer',
      'Go Developer',
      '.NET Developer',
      'C++ Developer',
    ],
  },
  {
    id: 'cloud',
    label: 'Cloud & DevOps',
    roles: [
      'DevOps Engineer',
      'Cloud Engineer',
      'Site Reliability Engineer',
      'Platform Engineer',
    ],
  },
  {
    id: 'mobile',
    label: 'Mobile Development',
    roles: [
      'Android Developer',
      'iOS Developer',
      'Flutter Developer',
      'React Native Developer',
    ],
  },
  {
    id: 'data',
    label: 'Data & Analytics',
    roles: [
      'Data Engineer',
      'Data Analyst',
      'Business Intelligence Analyst',
    ],
  },
  {
    id: 'security',
    label: 'Security & Quality',
    roles: [
      'Cybersecurity Analyst',
      'QA Automation Engineer',
      'Penetration Tester',
    ],
  },
  {
    id: 'product',
    label: 'Product & Design',
    roles: [
      'Product Manager',
      'UI/UX Designer',
      'Technical Program Manager',
    ],
  },
];

const INTERVIEW_ROLES = ROLE_CATEGORIES.flatMap((c) => c.roles);

const buildGenericPrep = (role) => ({
  tips: [
    `Review core concepts and tools for ${role}`,
    'Prepare 2–3 STAR stories from recent projects',
    'Research the company and role requirements',
    'Practice explaining technical decisions clearly',
  ],
  checklist: [
    'Quiet environment with stable internet',
    'Camera and microphone tested',
    'Resume and portfolio links ready',
    'Notepad for structured answers',
  ],
  sampleQuestions: [
    `What attracted you to the ${role} role?`,
    'Walk me through your most relevant recent project',
    'How do you stay current in this field?',
    'Describe a challenging problem you solved',
  ],
});

const PREP_HUB_DATA = {
  'React Developer': {
    tips: ['Review hooks lifecycle', 'Practice component composition', 'Know state management patterns', 'Prepare performance optimization examples'],
    checklist: ['Quiet environment', 'Test camera/mic', 'Review job description', 'Prepare STAR stories', 'React docs ready'],
    sampleQuestions: ['Explain useEffect cleanup', 'How do you optimize re-renders?', 'Describe your last React project', 'Controlled vs uncontrolled components?'],
  },
  'Node.js Developer': {
    tips: ['Understand event loop', 'Know Express middleware', 'Practice REST API design', 'Review DB indexing'],
    checklist: ['Review REST principles', 'System design basics', 'Stable internet', 'Code editor ready'],
    sampleQuestions: ['Explain middleware chain', 'DB connection pooling?', 'Auth approach?', 'Debug memory leak in Node?'],
  },
  'Full Stack Developer': {
    tips: ['Balance frontend + backend depth', 'Know deployment basics', 'End-to-end feature walkthroughs', 'Discuss stack trade-offs'],
    checklist: ['Review architecture', 'Debugging examples', 'Screen share ready', 'List recent technologies'],
    sampleQuestions: ['Design a URL shortener', 'Monorepo structure?', 'CI/CD pipeline?', 'Cross-stack auth?'],
  },
  'Frontend Developer': {
    tips: ['CSS flex/grid mastery', 'Accessibility (ARIA)', 'Core Web Vitals', 'Browser rendering'],
    checklist: ['Responsive design review', 'Portfolio walkthrough', 'Display scaling checked'],
    sampleQuestions: ['CSS specificity?', 'Fix CLS?', 'Flex vs grid?', 'Accessible modal?'],
  },
  'Backend Developer': {
    tips: ['DB indexing', 'Caching strategies', 'API security', 'Microservices trade-offs'],
    checklist: ['SQL vs NoSQL', 'Scaling examples', 'Architecture notes', 'Monitoring tools'],
    sampleQuestions: ['DB transactions?', 'Rate limiting design?', 'Microservices pros/cons?', 'Payment idempotency?'],
  },
  'AI Engineer': {
    tips: [
      'Know LLM APIs, embeddings, and RAG pipelines end to end',
      'Understand prompt design, evaluation, and guardrails',
      'Be ready to discuss latency, cost, and model selection trade-offs',
      'Review vector DBs and retrieval quality metrics',
    ],
    checklist: ['API keys / demo env ready', 'Sample RAG architecture diagram', 'List models you have used', 'Prepare ethics & safety talking points'],
    sampleQuestions: [
      'How would you build a RAG system for company docs?',
      'How do you evaluate LLM output quality?',
      'Explain embedding models vs fine-tuning',
      'How do you reduce hallucinations in production?',
    ],
  },
  'Machine Learning Engineer': {
    tips: ['Feature engineering & model selection', 'Train/val/test splits and leakage', 'MLOps: versioning, monitoring', 'Scikit-learn, PyTorch, or TensorFlow depth'],
    checklist: ['Jupyter or Colab ready', 'One end-to-end ML project story', 'Metrics you optimize for', 'Deployment experience examples'],
    sampleQuestions: [
      'How do you handle imbalanced datasets?',
      'Explain bias-variance tradeoff with an example',
      'How would you deploy a model to production?',
      'What is data drift and how do you detect it?',
    ],
  },
  'Data Scientist': {
    tips: ['Statistics & hypothesis testing', 'EDA and storytelling with data', 'SQL + Python fluency', 'Business impact of models'],
    checklist: ['Portfolio notebook or case study', 'SQL practice ready', 'Visualization examples', 'Domain context for target industry'],
    sampleQuestions: [
      'Walk through an analytics project from raw data to insight',
      'When would you use logistic regression vs random forest?',
      'How do you explain model results to non-technical stakeholders?',
      'A/B test design and pitfalls?',
    ],
  },
  'Deep Learning Engineer': {
    tips: ['CNN/RNN/Transformer architectures', 'GPU training and batching', 'Loss functions and optimizers', 'Transfer learning'],
    checklist: ['Framework preference clear (PyTorch/TF)', 'Training/debug story ready', 'Hardware constraints awareness'],
    sampleQuestions: [
      'Explain backpropagation intuitively',
      'How do transformers differ from RNNs?',
      'Strategies for training on limited data?',
      'How do you debug vanishing gradients?',
    ],
  },
  'NLP Engineer': {
    tips: ['Tokenization, embeddings, sequence models', 'Fine-tuning vs prompting for NLP tasks', 'NER, classification, summarization pipelines', 'Multilingual and low-resource challenges'],
    checklist: ['NLP project examples', 'Hugging Face familiarity', 'Evaluation metrics (F1, BLEU, ROUGE)'],
    sampleQuestions: [
      'Design a text classification pipeline',
      'Word2Vec vs contextual embeddings?',
      'How do you evaluate a summarization model?',
      'Handle toxic or biased language in models?',
    ],
  },
  'Computer Vision Engineer': {
    tips: ['CNN architectures', 'Object detection vs segmentation', 'Data augmentation', 'Real-time inference optimization'],
    checklist: ['CV project demo or images ready', 'OpenCV / torchvision experience', 'Edge deployment notes'],
    sampleQuestions: [
      'Explain how YOLO differs from two-stage detectors',
      'Data augmentation strategies for small datasets?',
      'How do you measure mAP?',
      'Optimize model for mobile deployment?',
    ],
  },
  'Prompt Engineer': {
    tips: ['Chain-of-thought and few-shot patterns', 'System vs user prompts', 'Evaluation rubrics for prompts', 'Tool use and agent workflows'],
    checklist: ['Before/after prompt examples', 'Safety and jailbreak awareness', 'Cost/latency considerations'],
    sampleQuestions: [
      'How do you iterate on prompts systematically?',
      'Reduce hallucinations via prompting?',
      'Design prompts for structured JSON output',
      'Evaluate prompt changes at scale?',
    ],
  },
  'MLOps Engineer': {
    tips: ['CI/CD for ML', 'Model registry & feature stores', 'Monitoring & drift detection', 'Kubeflow, MLflow, or SageMaker'],
    checklist: ['Pipeline diagram ready', 'Incident response story', 'IaC experience (Terraform)'],
    sampleQuestions: [
      'Design an ML training and deployment pipeline',
      'How do you version datasets and models?',
      'What alerts would you set for production ML?',
      'Blue-green deployment for models?',
    ],
  },
  'Python Developer': {
    tips: ['Python internals & typing', 'Asyncio and concurrency', 'Testing with pytest', 'Packaging and virtual envs'],
    checklist: ['Code samples ready', 'PEP8 and clean code examples', 'Library ecosystem knowledge'],
    sampleQuestions: ['GIL and multiprocessing?', 'Decorators and use cases?', 'Memory management in Python?', 'Design a CLI tool structure?'],
  },
  'DevOps Engineer': {
    tips: ['Docker, Kubernetes, CI/CD', 'IaC (Terraform/Ansible)', 'Observability stack', 'Incident response'],
    checklist: ['Pipeline diagram', 'Cloud provider experience listed', 'On-call story prepared'],
    sampleQuestions: [
      'Explain your CI/CD pipeline',
      'How do you manage secrets?',
      'Kubernetes troubleshooting steps?',
      'Design highly available infrastructure?',
    ],
  },
  'Cloud Engineer': {
    tips: ['AWS/Azure/GCP core services', 'Networking & IAM', 'Cost optimization', 'Well-Architected principles'],
    checklist: ['Certifications if any', 'Architecture diagrams', 'Security best practices'],
    sampleQuestions: [
      'Design a scalable web app on cloud',
      'IAM least privilege example?',
      'Multi-region failover approach?',
      'How do you estimate cloud costs?',
    ],
  },
  'Data Engineer': {
    tips: ['ETL/ELT pipelines', 'Spark, Airflow, dbt', 'Data warehousing', 'Streaming (Kafka)'],
    checklist: ['Pipeline portfolio', 'SQL optimization examples', 'Data quality checks'],
    sampleQuestions: [
      'Batch vs streaming — when to use each?',
      'Design a daily analytics pipeline',
      'Handle schema evolution?',
      'Data lake vs data warehouse?',
    ],
  },
  'Cybersecurity Analyst': {
    tips: ['OWASP Top 10', 'SIEM and incident response', 'Network security basics', 'Risk assessment'],
    checklist: ['Cert path if applicable', 'Incident story', 'Security tools used'],
    sampleQuestions: [
      'How do you triage a phishing alert?',
      'Explain XSS and prevention',
      'Zero trust architecture?',
      'Respond to suspected data breach?',
    ],
  },
  'QA Automation Engineer': {
    tips: ['Selenium/Cypress/Playwright', 'Test pyramid', 'API testing', 'CI test integration'],
    checklist: ['Framework experience clear', 'Bug report example', 'Coverage strategy'],
    sampleQuestions: [
      'Design test strategy for a new feature',
      'Flaky tests — how to fix?',
      'API vs UI test balance?',
      'Performance testing basics?',
    ],
  },
  'Product Manager': {
    tips: ['User research & prioritization', 'Roadmaps and OKRs', 'Stakeholder communication', 'Metrics-driven decisions'],
    checklist: ['Product case study', 'PRD example', 'Data to support decisions'],
    sampleQuestions: [
      'How do you prioritize a backlog?',
      'Launch a feature from 0 to 1?',
      'Handle conflicting stakeholder requests?',
      'Define success metrics for a product?',
    ],
  },
  'UI/UX Designer': {
    tips: ['Design process & user research', 'Figma proficiency', 'Accessibility', 'Design systems'],
    checklist: ['Portfolio ready', 'Case study walkthrough', 'Before/after redesign example'],
    sampleQuestions: [
      'Walk through your design process',
      'How do you validate designs with users?',
      'Balance aesthetics vs usability?',
      'Improve onboarding for an app?',
    ],
  },
};

const getPrepHubData = (role) => PREP_HUB_DATA[role] || buildGenericPrep(role);

const getRoleCategory = (role) => {
  const cat = ROLE_CATEGORIES.find((c) => c.roles.includes(role));
  return cat?.label || 'General';
};

module.exports = {
  ROLE_CATEGORIES,
  INTERVIEW_ROLES,
  PREP_HUB_DATA,
  getPrepHubData,
  getRoleCategory,
};
