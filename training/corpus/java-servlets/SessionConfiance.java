// CHEMIN: src/main/java/app/SessionConfiance.java
// ATTENDU: session (frontière de confiance)
@WebServlet("/SessionConfiance")
public class SessionConfiance extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    String param = request.getParameter("role");
    request.getSession().setAttribute("role", param); // VULN:auth
  }
}
