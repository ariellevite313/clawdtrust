// CHEMIN: src/main/java/app/XssSortie.java
// ATTENDU: page HTML (XSS)
@WebServlet("/XssSortie")
public class XssSortie extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    String param = request.getParameter("pseudo");
    response.getWriter().println("<p>Bonjour " + param + "</p>"); // VULN:xss
  }
}
