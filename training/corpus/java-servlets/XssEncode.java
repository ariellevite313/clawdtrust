// CHEMIN: src/main/java/app/XssEncode.java
// ATTENDU: rien
@WebServlet("/XssEncode")
public class XssEncode extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    String param = request.getParameter("pseudo");
    response.getWriter().println("<p>Bonjour " + org.owasp.esapi.ESAPI.encoder().encodeForHTML(param) + "</p>");
  }
}
