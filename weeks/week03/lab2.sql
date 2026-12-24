-- CS 4600/5200 · Lab 2: queries, joins and NULLs
-- Name: ____________________
--
-- Reload this week's database first (it has seven tables):
--   psql -d university -f university.sql
-- Write each query under its comment. Then run the whole file with
--   psql -d university -e -f lab2.sql > lab2_output.txt 2>&1
-- On Windows, add -U postgres after psql. End every query with a semicolon.
-- This is a practice lab, not graded: compare your output with the answers in
-- Brightspace.

-- Q1. course_id, title and credits of every 4-credit course, by title.


-- Q2. Name and tot_cred of students with 50 to 100 credits, most first.


-- Q3. Physics and Biology instructors: name, salary, raised (4%, to cents). Use IN.


-- Q4. Every Fall 2025 grade: student name, course title, grade; by name, then title.


-- Q5. Students whose advisor earns more than 90,000, with the advisor's name.


-- Q6. Every department with its instructors' names; empty departments too.


-- Q7. Students who have never taken a course. Use an outer join.


-- Q8. Instructors who both teach and advise. INTERSECT on ids, then names.


-- Q9. Enrollments without an A: name, course_id, grade ('in progress' if none yet).


-- Q10. Students who took a section taught by their own advisor, each once.


-- Q11. (Go further, optional) Pairs of students in the same section, each pair once.


-- Q12. (Go further, optional) Q7 again, with EXCEPT and no outer join.

