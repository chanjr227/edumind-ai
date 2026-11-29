import { NavLink } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import "../styles/Dashboard.css";

function Dashboard() {
  const { user } = useAuth();

  const stats = [
    {
      label: "Enrolled Courses",
      value: "08",
      icon: "▤",
      detail: "+2 this month",
    },
    {
      label: "Completed Lessons",
      value: "24",
      icon: "✓",
      detail: "Keep it up!",
    },
    {
      label: "Learning Hours",
      value: "36.5",
      icon: "◷",
      detail: "This month",
    },
    {
      label: "Certificates",
      value: "03",
      icon: "♧",
      detail: "Achievements earned",
    },
  ];

  const courses = [
    {
      title: "Complete React TypeScript",
      category: "Web Development",
      progress: 75,
      lessons: "18 / 24 lessons",
      color: "blue",
    },
    {
      title: "Complete Node.js Advanced",
      category: "Backend Development",
      progress: 45,
      lessons: "9 / 20 lessons",
      color: "purple",
    },
    {
      title: "UI/UX Design Fundamentals",
      category: "Design",
      progress: 30,
      lessons: "6 / 20 lessons",
      color: "cyan",
    },
  ];

  return (
    <>
      <section className="dashboard-welcome">
        <div>
          <span className="welcome-eyebrow">YOUR LEARNING SPACE</span>

          <h1>
            Welcome back, {user?.name?.split(" ")[0] || "Learner"}!
            <span> ✨</span>
          </h1>

          <p>
            Continue your learning journey and achieve something great today.
          </p>
        </div>

        <div className="welcome-decoration">
          <div className="welcome-decoration-circle">✦</div>
          <div className="welcome-decoration-orbit" />
        </div>
      </section>

      <section className="dashboard-stats">
        {stats.map((stat) => (
          <article className="stat-card" key={stat.label}>
            <div className="stat-card-top">
              <span>{stat.label}</span>
              <div className="stat-icon">{stat.icon}</div>
            </div>

            <h3>{stat.value}</h3>
            <p>{stat.detail}</p>
          </article>
        ))}
      </section>

      <section className="dashboard-content-grid">
        <div className="dashboard-courses-section">
          <div className="section-heading">
            <div>
              <h3>Continue Learning</h3>
              <p>Pick up where you left off.</p>
            </div>

            <NavLink to="/courses" className="view-all-button">
              View all <span>→</span>
            </NavLink>
          </div>

          <div className="course-list">
            {courses.map((course) => (
              <article className="course-card" key={course.title}>
                <div className={`course-thumbnail ${course.color}`}>
                  <span>EDU</span>
                  <strong>
                    {course.title.includes("React")
                      ? "REACT"
                      : course.title.includes("Node")
                        ? "NODE"
                        : "DESIGN"}
                  </strong>
                </div>

                <div className="course-details">
                  <span className="course-category">{course.category}</span>

                  <h4>{course.title}</h4>

                  <div className="course-progress-info">
                    <span>{course.lessons}</span>
                    <strong>{course.progress}%</strong>
                  </div>

                  <div className="progress-track">
                    <div
                      className={`progress-fill ${course.color}`}
                      style={{ width: `${course.progress}%` }}
                    />
                  </div>
                </div>

                <NavLink to="/courses" className="continue-course-button">
                  Continue
                </NavLink>
              </article>
            ))}
          </div>
        </div>

        <aside className="dashboard-right-column">
          <section className="weekly-goal-card">
            <div className="section-heading">
              <div>
                <h3>Weekly Goal</h3>
                <p>Your learning consistency</p>
              </div>

              <span className="goal-icon">◎</span>
            </div>

            <div className="goal-progress">
              <div className="goal-progress-inner">
                <strong>4/5</strong>
                <span>Days</span>
              </div>
            </div>

            <p className="goal-description">
              Great progress! One more day to reach your weekly goal.
            </p>
          </section>

          <section className="activity-card">
            <div className="section-heading">
              <div>
                <h3>Recent Activity</h3>
                <p>Your latest learning updates</p>
              </div>
            </div>

            <div className="activity-item">
              <span className="activity-dot blue-dot" />
              <div>
                <strong>Completed a lesson</strong>
                <p>React Components</p>
                <small>Today</small>
              </div>
            </div>

            <div className="activity-item">
              <span className="activity-dot purple-dot" />
              <div>
                <strong>Started a course</strong>
                <p>Node.js Advanced</p>
                <small>Yesterday</small>
              </div>
            </div>

            <div className="activity-item">
              <span className="activity-dot cyan-dot" />
              <div>
                <strong>Earned a certificate</strong>
                <p>JavaScript Fundamentals</p>
                <small>2 days ago</small>
              </div>
            </div>
          </section>
        </aside>
      </section>
    </>
  );
}

export default Dashboard;
