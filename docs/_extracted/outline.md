# Final System Presentation Outline + Rubric (plain-text dump)

Source: docs/Final System Presentation Outline.pdf (unmodified original). Generated with pypdf; table cells may be flattened. Do not edit by hand; regenerate from the .pdf.

IT313 - Final System Presentation Outline 
Course: Advanced Database Systems 
Purpose: To present the full database design, implementation, and optimization of the system. 
I. Introduction (1–2 minutes) 
1. Project Title 
2. Team Members and Roles 
3. Brief System Overview 
o What the system does 
o Target users 
o Main problem addressed 
II. Database Design (ERD & Schema) – 20% (5–7 minutes) 
1. Conceptual Design 
o Presentation of Entity-Relationship Diagram (ERD) 
o Explanation of entities, attributes, and relationships 
2. Logical & Physical Design 
o Normalization steps (1NF → 3NF) 
o Key definitions (primary keys, foreign keys, constraints) 
3. Database Schema 
o Tables and relationships as implemented in DBMS 
o Sample CREATE TABLE statements (highlight constraints) 
III. Security Implementation – 25% (5–7 minutes) 
1. User Roles & Privilege Assignment 
o Types of users (admin, staff, clients, etc.) 
o GRANT and REVOKE examples 
2. Authentication & Authorization 
o How users log in and what each role can access 
3. SQL Injection Prevention (optional) 
o Use of prepared statements / parameter binding 
o Input validation measures 
o Demo: how injection attempts are handled 
4. Additional Security Measures (optional) 
o Password hashing 
o Database auditing logs 
o Stored procedure restrictions 
IV. Advanced SQL Features – 15% (4–5 minutes) 
Present and explain real examples used in the system: 
1. Subqueries 
2. Views 
3. Stored Procedures (SPs) 
4. Triggers 
5. Functions 
Show screenshots or run short demos of each. 
 

V. Transaction Management – 15% (4–5 minutes) 
1. Transaction Examples 
o commit and rollback operations 
o sample code/execution 
2. Concurrency Control 
o Locking or mechanism used (shared, exclusive) 
3. Isolation Levels 
o What isolation level is used and why 
o Demonstrate how it prevents common issues (dirty read, phantom read, etc.) 
VI. Indexing & Query Optimization – 10% (3–4 minutes) 
1. List of Indexes Used 
o Single-column indexes 
o Composite indexes (if used) 
2. Before vs After Performance 
o Query execution time comparison 
o EXPLAIN / EXPLAIN ANALYZE output (optional but recommended) 
3. Justification of Index Choices 
VII. System Demonstration – 5 minutes 
1. Key Features Flow 
o Show core functions tied to DB operations 
o Demonstrate secure login 
o A critical transaction workflow 
o Features using advanced SQL 
2. Error Handling 
o Example of validation 
o How the system handles failures 
VIII. Integration of Peer Feedback – 15% (2–3 minutes) 
1. Summary of Feedback Received (during checkpoints) 
2. Changes Made Based on Feedback 
3. How changes improved the system 
IX. Conclusion (1–2 minutes) 
1. Summary of Technical Highlights 
2. Challenges and Learning Experiences 
3. Future Improvements 
X. Q&A (3–5 minutes) 
 
 
 
 
 

 
Rubrics for System Presentation 
Criteria Weight Excellent Proficient Satisfactory Needs Improvement 
Database Design 20% ERD is complete and 
accurate; fully normalized; 
schema fully aligned with 
ERD; no redundancy. 
Mostly accurate 
ERD; minor 
normalization 
issues; schema 
mostly aligned. 
ERD has noticeable 
errors; partial 
normalization; some 
schema mismatch. 
ERD 
incomplete/incorrect; no 
normalization; schema 
poorly structured. 
Security 
Implementation 
25% Strong user management; 
correct privilege 
assignment; SQL injection 
prevention implemented 
(prepared statements, 
sanitization); security 
testing performed. 
User roles and 
privileges 
implemented with 
minor issues; basic 
SQL injection 
prevention present. 
Partial user 
management; 
inconsistent privilege 
assignment; limited 
SQL injection 
protection. 
No user management; 
incorrect privileges; no 
SQL injection 
prevention. 
Advanced SQL 
Features 
15% Correct and effective use 
of subqueries, views, 
procedures, triggers, and 
functions. 
Most features 
implemented 
correctly with 
minimal issues. 
Few features used or 
partly implemented. 
Minimal or no 
implementation of 
advanced SQL features. 
Transaction 
Management 
15% Proper transaction 
handling (commit/rollback); 
addresses concurrency; 
correct use of isolation 
levels. 
Transactions 
implemented with 
minor issues; 
isolation levels 
partly justified. 
Basic transactions 
used; limited 
concurrency 
handling; no proper 
isolation levels. 
No proper transaction 
control or concurrency 
handling. 
Indexing & 
Optimization 
10% Appropriate indexes 
applied; performance 
significantly improved and 
demonstrated. 
Correct indexes 
applied with 
moderate 
performance 
improvement. 
Indexing attempted 
but unnecessary or 
poorly applied. 
No indexing or indexing 
worsens performance. 
Presentation & Peer 
Feedback 
15% Clear, organized, confident 
presentation; strong 
system understanding; 
peer feedback effectively 
integrated. 
Clear presentation 
with minor gaps; 
feedback partially 
integrated. 
Understandable but 
lacks clarity or 
organization; 
feedback 
acknowledged but 
not integrated. 
Unclear or incomplete 
presentation; no 
evidence of using 
feedback. 
 