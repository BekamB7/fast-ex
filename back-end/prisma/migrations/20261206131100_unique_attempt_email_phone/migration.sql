-- AlterTable
ALTER TABLE `student_attempts` MODIFY `studentEmail` VARCHAR(100) NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX `student_attempts_examId_studentEmail_studentPhone_key` ON `student_attempts`(`examId`, `studentEmail`, `studentPhone`);

-- DropIndex
DROP INDEX `student_attempts_examId_studentPhone_studentName_key` ON `student_attempts`;
