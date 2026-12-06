// src/controllers/student.controller.js
import { prisma } from '../utils/db.js'
import { respondWithDatabaseUnavailable } from '../utils/errors.js'
import { z } from 'zod'

// ============================================
// VALIDATION SCHEMAS
// ============================================

const validateCodeSchema = z.object({
  examCode: z.string().min(3).max(20),
})

const studentPhoneSchema = z.string()
  .trim()
  .regex(/^\+?[0-9\s().-]+$/, 'Enter a valid phone number')
  .refine((phone) => {
    const digits = phone.replace(/\D/g, '')
    return digits.length >= 7 && digits.length <= 15
  }, 'Phone number must contain 7 to 15 digits')

const startExamSchema = z.object({
  examCode: z.string().min(3).max(20),
  studentName: z.string().trim().min(2).max(100),
  studentPhone: studentPhoneSchema,
  studentEmail: z.string().trim().email().transform((email) => email.toLowerCase()),
  batchYear: z.union([z.number(), z.string()]),
})

const checkExamAttemptSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().transform((email) => email.toLowerCase()),
  phone: studentPhoneSchema,
  batchYear: z.union([z.number(), z.string()]),
})

const submitExamSchema = z.object({
  attemptId: z.string().uuid(),
  answers: z.record(z.string(), z.any()),
})

// ============================================
// CONTROLLER FUNCTIONS
// ============================================

function batchMismatchResponse(res, batchYear) {
  return res.status(400).json({
    error: 'BATCH_MISMATCH',
    message: `This exam is for the ${batchYear} batch only.`,
  })
}

function alreadyTakenResponse(res, attempt) {
  return res.status(409).json({
    alreadyTaken: true,
    submittedAt: attempt.submittedAt,
    score: attempt.score,
    totalQuestions: attempt.totalQuestions,
    percentage: Number(attempt.percentage),
  })
}

export async function checkExamAttempt(req, res) {
  try {
    const validated = checkExamAttemptSchema.parse(req.body)
    const { slug, examCode } = req.params

    const organization = await prisma.organization.findUnique({
      where: { slug, isActive: true },
      select: { id: true },
    })

    if (!organization) {
      return res.status(404).json({ error: 'Organization not found' })
    }

    const exam = await prisma.exam.findFirst({
      where: {
        examCode,
        organizationId: organization.id,
        isActive: true,
      },
      select: { id: true, batchYear: true },
    })

    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' })
    }

    if (Number(validated.batchYear) !== exam.batchYear) {
      return batchMismatchResponse(res, exam.batchYear)
    }

    const email = validated.email.trim().toLowerCase()
    const phone = validated.phone.trim()
    const existing = await prisma.studentAttempt.findFirst({
      where: {
        examId: exam.id,
        studentEmail: email,
        studentPhone: phone,
      },
      select: {
        submittedAt: true,
        score: true,
        totalQuestions: true,
        percentage: true,
      },
    })

    if (existing) {
      return alreadyTakenResponse(res, existing)
    }

    return res.json({ alreadyTaken: false })
  } catch (error) {
    console.error('Check exam attempt error:', error)

    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Invalid input', details: error.errors })
    }
    if (respondWithDatabaseUnavailable(res, error)) return

    return res.status(500).json({ error: 'Internal server error' })
  }
}

/**
 * Validate Exam Code
 * Check if exam code exists and is active
 */
export async function validateExamCode(req, res) {
  try {
    const { examCode } = validateCodeSchema.parse(req.body)

    const exam = await prisma.exam.findUnique({
      where: { examCode: examCode },
      include: {
        organization: {
          select: {
            name: true,
            slug: true,
          },
        },
        _count: {
          select: { attempts: true },
        },
      },
    })

    if (!exam) {
      return res.status(404).json({ 
        error: 'Invalid exam code. Please check and try again.' 
      })
    }

    if (!exam.isActive) {
      return res.status(403).json({ 
        error: 'This exam is currently inactive. Please contact your administrator.' 
      })
    }

    return res.json({
      valid: true,
      exam: {
        id: exam.id,
        examCode: exam.examCode,
        title: exam.title,
        description: exam.description,
        organization: exam.organization.name,
        organizationSlug: exam.organization.slug,
        batchYear: exam.batchYear,
        language: exam.language,
        totalQuestions: exam.totalQuestions,
        timeLimitMinutes: exam.timeLimitMinutes,
        passingScore: exam.passingScore,
        totalAttempts: exam._count.attempts,
      },
    })

  } catch (error) {
    console.error('Validate code error:', error)
    
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        error: 'Invalid input', 
        details: error.errors 
      })
    }
    if (respondWithDatabaseUnavailable(res, error)) return

    return res.status(500).json({ error: 'Internal server error' })
  }
}

/**
 * Start Exam
 * Create new attempt or resume existing one
 */
export async function startExam(req, res) {
  try {
    const validated = startExamSchema.parse(req.body)
    const email = validated.studentEmail.trim().toLowerCase()
    const phone = validated.studentPhone.trim()

    // Get organization from URL param if available
    const { slug } = req.params || {}

    // Find the exam
    const whereClause = {
      examCode: validated.examCode,
      isActive: true,
    }

    // If slug is provided, filter by organization
    if (slug) {
      const organization = await prisma.organization.findUnique({
        where: { slug: slug, isActive: true },
      })

      if (!organization) {
        return res.status(404).json({ error: 'Organization not found' })
      }

      whereClause.organizationId = organization.id
    }

    const exam = await prisma.exam.findFirst({
      where: whereClause,
      include: {
        questions: {
          select: {
            id: true,
            questionNumber: true,
            questionText: true,
            questionType: true,
            optionA: true,
            optionB: true,
            optionC: true,
            optionD: true,
            marks: true,
          },
          orderBy: { questionNumber: 'asc' },
        },
        organization: {
          select: {
            name: true,
            slug: true,
          },
        },
      },
    })

    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' })
    }

    if (Number(validated.batchYear) !== exam.batchYear) {
      return batchMismatchResponse(res, exam.batchYear)
    }

    const existing = await prisma.studentAttempt.findFirst({
      where: {
        examId: exam.id,
        studentEmail: email,
        studentPhone: phone,
      },
      select: {
        submittedAt: true,
        score: true,
        totalQuestions: true,
        percentage: true,
      },
    })

    if (existing) {
      return alreadyTakenResponse(res, existing)
    }

    // Create new attempt
    let attempt
    try {
      attempt = await prisma.studentAttempt.create({
        data: {
          examId: exam.id,
          studentName: validated.studentName.trim(),
          studentPhone: phone,
          studentEmail: email,
          batchYear: exam.batchYear,
          language: exam.language,
          examCode: exam.examCode,
          totalQuestions: exam.totalQuestions,
          status: 'in_progress',
        },
      })
    } catch (error) {
      if (error.code !== 'P2002') throw error

      const duplicate = await prisma.studentAttempt.findFirst({
        where: {
          examId: exam.id,
          studentEmail: email,
          studentPhone: phone,
        },
        select: {
          submittedAt: true,
          score: true,
          totalQuestions: true,
          percentage: true,
        },
      })

      if (!duplicate) throw error
      return alreadyTakenResponse(res, duplicate)
    }

    return res.json({
      attemptId: attempt.id,
      exam: {
        id: exam.id,
        title: exam.title,
        examCode: exam.examCode,
        organization: exam.organization.name,
        organizationSlug: exam.organization.slug,
        batchYear: exam.batchYear,
        language: exam.language,
        timeLimitMinutes: exam.timeLimitMinutes,
        totalQuestions: exam.totalQuestions,
      },
      questions: exam.questions,
      studentInfo: {
        name: attempt.studentName,
        phone: attempt.studentPhone,
        email: attempt.studentEmail,
      },
      answers: {},
      startedAt: attempt.startedAt,
      isResume: false,
    })

  } catch (error) {
    console.error('Start exam error:', error)
    
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        error: 'Invalid input', 
        details: error.errors 
      })
    }
    if (respondWithDatabaseUnavailable(res, error)) return

    return res.status(500).json({ error: 'Internal server error' })
  }
}

/**
 * Submit Exam
 * Grade answers and save results
 */
export async function submitExam(req, res) {
  try {
    const { attemptId, answers } = submitExamSchema.parse(req.body)

    const attempt = await prisma.studentAttempt.findUnique({
      where: { id: attemptId },
      include: {
        exam: {
          include: {
            questions: true,
            organization: {
              select: {
                name: true,
                slug: true,
              },
            },
          },
        },
      },
    })

    if (!attempt) {
      return res.status(404).json({ error: 'Attempt not found' })
    }

    if (attempt.status !== 'in_progress') {
      return res.status(400).json({ 
        error: `This exam has already been ${attempt.status}` 
      })
    }

    // Calculate score
    let score = 0
    const totalQuestions = attempt.exam.totalQuestions
    const questions = attempt.exam.questions
    let correctCount = 0
    let incorrectCount = 0

    for (const question of questions) {
      const userAnswer = answers[question.id]
      
      if (userAnswer !== undefined && userAnswer !== null && userAnswer !== '') {
        let isCorrect = false
        
        if (question.questionType === 'mcq' || question.questionType === 'truefalse') {
          isCorrect = String(userAnswer).toUpperCase() === String(question.correctAnswer).toUpperCase()
        } else if (question.questionType === 'fillblank') {
          isCorrect = String(userAnswer).toLowerCase().trim() === String(question.correctAnswer).toLowerCase().trim()
        }
        
        if (isCorrect) {
          score += question.marks || 1
          correctCount++
        } else {
          incorrectCount++
        }
      } else {
        incorrectCount++ // Unanswered counts as incorrect
      }
    }

    // Calculate percentage
    const maxScore = questions.reduce((sum, q) => sum + (q.marks || 1), 0)
    const percentage = Math.round((score / maxScore) * 100 * 100) / 100

    // Update attempt
    const updatedAttempt = await prisma.studentAttempt.update({
      where: { id: attemptId },
      data: {
        score: score,
        percentage: percentage,
        answersJson: answers,
        status: 'submitted',
        submittedAt: new Date(),
      },
      include: {
        exam: {
          select: {
            title: true,
            examCode: true,
            passingScore: true,
            totalQuestions: true,
          },
        },
      },
    })

    const passed = score >= updatedAttempt.exam.passingScore

    return res.json({
      success: true,
      message: 'Exam submitted successfully!',
      attemptId: updatedAttempt.id,
      studentName: updatedAttempt.studentName,
      studentPhone: updatedAttempt.studentPhone,
      examTitle: updatedAttempt.exam.title,
      examCode: updatedAttempt.exam.examCode,
      score: score,
      maxScore: maxScore,
      totalQuestions: totalQuestions,
      correctAnswers: correctCount,
      incorrectAnswers: incorrectCount,
      percentage: percentage,
      passingScore: updatedAttempt.exam.passingScore,
      passed: passed,
      status: updatedAttempt.status,
      submittedAt: updatedAttempt.submittedAt,
    })

  } catch (error) {
    console.error('Submit exam error:', error)
    
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        error: 'Invalid input', 
        details: error.errors 
      })
    }
    if (respondWithDatabaseUnavailable(res, error)) return

    return res.status(500).json({ error: 'Internal server error' })
  }
}

/**
 * Get Student Result
 * View result by attempt ID
 */
export async function getStudentResult(req, res) {
  try {
    const { attemptId } = req.params

    const attempt = await prisma.studentAttempt.findUnique({
      where: { id: attemptId },
      include: {
        exam: {
          select: {
            title: true,
            examCode: true,
            passingScore: true,
            totalQuestions: true,
            organization: {
              select: {
                name: true,
                slug: true,
              },
            },
          },
        },
      },
    })

    if (!attempt) {
      return res.status(404).json({ error: 'Attempt not found' })
    }

    if (attempt.status !== 'submitted') {
      return res.status(409).json({
        error: 'Result is not available until the exam is submitted',
      })
    }

    const passed = attempt.score >= attempt.exam.passingScore

    return res.json({
      attempt: {
        id: attempt.id,
        studentName: attempt.studentName,
        studentPhone: attempt.studentPhone,
        studentEmail: attempt.studentEmail,
        examTitle: attempt.exam.title,
        examCode: attempt.exam.examCode,
        organization: attempt.exam.organization.name,
        organizationSlug: attempt.exam.organization.slug,
        score: attempt.score,
        totalQuestions: attempt.totalQuestions,
        percentage: Number(attempt.percentage),
        passingScore: attempt.exam.passingScore,
        passed: passed,
        status: attempt.status,
        submittedAt: attempt.submittedAt,
        startedAt: attempt.startedAt,
      },
    })

  } catch (error) {
    console.error('Get result error:', error)
    if (respondWithDatabaseUnavailable(res, error)) return
    return res.status(500).json({ error: 'Internal server error' })
  }
}